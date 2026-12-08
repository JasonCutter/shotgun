"""Freeze public BTS observations and examiner-only outcomes. Does not run Surfer."""

import argparse
import csv
import hashlib
import io
import json
import zipfile
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

PROTOCOL = Path(__file__).with_name("u3-gate-arrival-stage1-protocol-2026-12-08.json")


def wire(value):
    return (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()


def digest(value):
    return hashlib.sha256(value).hexdigest()


def integer(value):
    number = float(value)
    if not number.is_integer():
        raise ValueError("Expected whole minutes.")
    return int(number)


def minute(value):
    code = integer(value)
    if code == 2400:
        return 0
    hour, mins = divmod(code, 100)
    if not (0 <= hour < 24 and 0 <= mins < 60):
        raise ValueError("Expected a valid local gate clock.")
    return hour * 60 + mins


def read_candidates(path, source, spec, protocol, used_routes):
    assert path.stat().st_size == source["bytes"]
    with path.open("rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == source["zipSha256"]
    allow = protocol["predictionInputs"]
    names = protocol["identityOnly"]
    assert not set(allow + names).intersection(protocol["examinerOnly"])
    result = defaultdict(dict)
    archive_stats = Counter()
    with zipfile.ZipFile(path) as archive, archive.open(source["member"]) as member:
        rows = csv.reader(io.TextIOWrapper(member, encoding="utf-8-sig", newline=""))
        columns = {name: idx for idx, name in enumerate(next(rows)) if name}
        identity_positions = [columns[name] for name in names]
        for line, row in enumerate(rows, 2):
            archive_stats["scanned"] += 1
            if len(row) <= columns["ActualElapsedTime"]:
                continue
            if row[columns["Cancelled"]] != "0.00" or row[columns["Diverted"]] != "0.00":
                continue
            target = row[columns["ArrDel15"]]
            if target not in ("0.00", "1.00"):
                continue
            try:
                scheduled_gate = minute(row[columns["CRSArrTime"]])
                observed_gate = minute(row[columns["ArrTime"]])
                minute(row[columns["CRSDepTime"]])
                minute(row[columns["DepTime"]])
                departure_delta = integer(row[columns["DepDelay"]])
                scheduled_elapsed = integer(row[columns["CRSElapsedTime"]])
                observed_elapsed = integer(row[columns["ActualElapsedTime"]])
                if scheduled_elapsed <= 0 or observed_elapsed <= 0:
                    continue
            except ValueError:
                continue
            direct = observed_gate - scheduled_gate
            measured_offset = departure_delta + observed_elapsed - scheduled_elapsed
            signed_day_correction = measured_offset - direct
            if signed_day_correction == 0:
                stratum = "normal-boundary" if measured_offset in (14, 15) else "normal-wide"
            elif abs(signed_day_correction) == 1440 and (direct >= 15) != (measured_offset >= 15):
                stratum = "calendar-shift"
            else:
                continue
            archive_stats["eligible:" + stratum] += 1
            if stratum not in spec["quotaByLabel"]:
                continue
            identity = [row[i] for i in identity_positions]
            when, carrier, flight_number, origin, destination, scheduled_departure = identity
            if not all(identity) or origin == destination:
                continue
            route = "|".join(sorted([origin, destination]))
            if route in used_routes:
                continue
            key = protocol["selectionSeed"] + "|" + "|".join(identity)
            rank = digest(key.encode())
            label = target == "1.00"
            bucket = result[(stratum, label)]
            if route in bucket and rank >= bucket[route]["rank"]:
                continue
            if date.fromisoformat(when).month != spec["month"]:
                raise ValueError("Published flight date disagrees with archive month.")
            witness = None
            if spec["role"] in ("development", "counterexamples"):
                reported_minutes = integer(row[columns["ArrDelay"]])
                if reported_minutes != measured_offset:
                    continue
                if spec["role"] == "counterexamples":
                    witness = {
                        "localClockDifferenceMinutes": direct,
                        "separateGateDurationOffsetMinutes": measured_offset,
                        "sourceArrDelayMinutes": reported_minutes,
                        "localClockComparisonAgreesWithPublisher": (direct >= 15) == label,
                    }
            bucket[route] = {
                "rank": rank,
                "route": route,
                "stratum": stratum,
                "caseId": "bts-gate-" + rank[:24],
                "sourceLine": line,
                "date": when,
                "identity": dict(zip(names, identity)),
                "observation": {name: row[columns[name]] for name in allow},
                "target": {"ArrDel15": target, "delayed": label},
                "counterWitness": witness,
            }
    return result, archive_stats


def allocate(buckets, quotas, used_routes):
    chosen = []
    for stratum, quota in quotas.items():
        for label in (False, True):
            options = sorted(buckets[(stratum, label)].values(), key=lambda item: item["rank"])
            distinct = [item for item in options if item["route"] not in used_routes][:quota]
            if len(distinct) != quota:
                raise ValueError(f"Insufficient independent routes in {stratum} for label {label}.")
            chosen.extend(distinct)
            used_routes.update(item["route"] for item in distinct)
    return sorted(chosen, key=lambda item: item["sourceLine"])


def artifacts(role, chosen):
    observations = []
    targets = []
    for case in chosen:
        case_id = {"caseId": case["caseId"]}
        observations.append({
            **case_id, "sourceLine": case["sourceLine"], "flight": case["identity"],
            "observation": case["observation"],
        })
        targets.append({**case_id, "publisher": case["target"]})
    if role == "development":
        for observation, target in zip(observations, targets, strict=True):
            observation["publisher"] = target["publisher"]
        targets = []
    return observations, targets


def write_artifact(root, folder, name, value):
    path = root / folder / name
    path.parent.mkdir(parents=True, exist_ok=True)
    envelope = wire(value)
    with path.open("xb") as stream:
        stream.write(envelope)
    assert path.read_bytes() == envelope
    return {"path": path.relative_to(root).as_posix(), "sha256": digest(envelope), "bytes": len(envelope)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive_directory", type=Path)
    parser.add_argument("output_directory", type=Path)
    args = parser.parse_args()
    protocol = json.loads(PROTOCOL.read_bytes())
    sources = json.loads((args.archive_directory / "bts-sources.json").read_bytes())
    assert not args.output_directory.exists(), "Use a new output directory for repeat verification."
    selected = {}
    used_routes = set()
    last_date = ""
    for spec in protocol["windows"]:
        source = sources[str(spec["month"])]
        buckets, stats = read_candidates(
            args.archive_directory / source["file"], source, spec, protocol, used_routes,
        )
        chosen = allocate(buckets, spec["quotaByLabel"], used_routes)
        dates = sorted(case["date"] for case in chosen)
        assert dates[0] > last_date
        last_date = dates[-1]
        selected[spec["role"]] = (source, chosen, dates, stats)
    expected = sum(2 * sum(spec["quotaByLabel"].values()) for spec in protocol["windows"])
    assert len(used_routes) == expected
    assert len({case["caseId"] for _, group, _, _ in selected.values() for case in group}) == expected
    may = selected["counterexamples"][1]
    assert all(case["counterWitness"]["localClockComparisonAgreesWithPublisher"] is False for case in may)

    root = args.output_directory
    manifest = {
        "schema": "surfer-u3-gate-arrival-stage1-manifest-v1",
        "dateLocal": protocol["dateLocal"],
        "protocolSha256": digest(wire(protocol)),
        "uniqueRoutes": len(used_routes),
        "uniqueCases": expected,
        "routeAndCaseOverlap": 0,
        "finalCandidateScored": False,
        "partitions": {},
    }
    for role, (source, chosen, dates, stats) in selected.items():
        observations, targets = artifacts(role, chosen)
        folder = "stage3-sealed" if role == "final" else "stage2-input"
        feature_ref = write_artifact(root, folder, f"{role}-observations.json", observations)
        target_ref = None
        if targets:
            reviewer = "stage3-sealed" if role == "final" else "stage2-examiner"
            target_ref = write_artifact(root, reviewer, f"{role}-targets.json", targets)
        manifest["partitions"][role] = {
            "source": source,
            "count": len(chosen),
            "dateRange": [dates[0], dates[-1]],
            "strata": dict(sorted(Counter(case["stratum"] for case in chosen).items())),
            "classCount": dict(sorted(Counter(str(case["target"]["delayed"]) for case in chosen).items())),
            "routeDigest": digest(wire(sorted(case["route"] for case in chosen))),
            "sourceLineDigest": digest(wire([case["sourceLine"] for case in chosen])),
            "archiveStatistics": dict(sorted(stats.items())),
            "observations": feature_ref,
            "examinerTargets": target_ref,
        }
    first = next(case for case in may if case["target"]["delayed"])
    second = next(case for case in may if not case["target"]["delayed"])
    manifest["counterWitnesses"] = [
        {key: case[key] for key in ("caseId", "sourceLine", "identity", "observation", "target", "counterWitness")}
        for case in (first, second)
    ]
    metadata = write_artifact(root, ".", "manifest.json", manifest)
    print(json.dumps({
        "manifestSha256": metadata["sha256"],
        "uniqueRoutes": manifest["uniqueRoutes"],
        "partitions": {role: {
            "count": part["count"], "dateRange": part["dateRange"], "strata": part["strata"],
        } for role, part in manifest["partitions"].items()},
        "counterexamples": [case["counterWitness"] for case in (first, second)],
        "finalCandidateScored": False,
    }, indent=2))


if __name__ == "__main__":
    main()
