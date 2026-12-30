#!/usr/bin/env python3
"""Kiểm tra tính hợp lệ của data/manifest.json và toàn bộ file câu hỏi data/*.json."""

import json
import os
import sys

VALID_ANSWERS = {"A", "B", "C", "D", "E", "F"}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST_PATH = os.path.join(ROOT, "data", "manifest.json")


def validate():
    errors = []
    warnings = []

    if not os.path.exists(MANIFEST_PATH):
        print("LỖI: Không tìm thấy data/manifest.json")
        return 1

    try:
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            manifest = json.load(f)
    except Exception as exc:
        print(f"LỖI cú pháp data/manifest.json: {exc}")
        return 1

    sources = manifest.get("sources")
    if not isinstance(sources, list):
        print("LỖI: Trường 'sources' trong data/manifest.json phải là mảng.")
        return 1

    seen_ids = set()
    total_q = 0

    for idx, src in enumerate(sources, start=1):
        sid = src.get("id")
        rel_file = src.get("file")
        title = src.get("title")

        if not sid or not rel_file or not title:
            errors.append(f"Nguồn #{idx}: thiếu 'id', 'title' hoặc 'file'.")
            continue
        if sid in seen_ids:
            errors.append(f"Nguồn '{sid}': bị trùng id trong manifest.json.")
        seen_ids.add(sid)

        full_path = os.path.join(ROOT, rel_file)
        if not os.path.exists(full_path):
            errors.append(f"Nguồn '{sid}': không tìm thấy file '{rel_file}'.")
            continue

        try:
            with open(full_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as exc:
            errors.append(f"Nguồn '{sid}' ({rel_file}): lỗi cú pháp JSON - {exc}")
            continue

        if not isinstance(data, dict):
            errors.append(f"Nguồn '{sid}': nội dung gốc phải là JSON object.")
            continue

        src_q = 0
        for topic_key, topic_obj in data.items():
            if not isinstance(topic_obj, dict):
                warnings.append(f"{rel_file} -> '{topic_key}': không phải object, đã bỏ qua.")
                continue
            for q_key, q in topic_obj.items():
                if q_key == "name":
                    continue
                if not isinstance(q, dict):
                    errors.append(f"{rel_file} -> {topic_key}.{q_key}: câu hỏi không phải object.")
                    continue
                stem = str(q.get("Q", "")).strip()
                if not stem:
                    errors.append(f"{rel_file} -> {topic_key}.{q_key}: thiếu nội dung câu hỏi 'Q'.")
                ans = str(q.get("A", "")).strip().upper()
                if ans not in VALID_ANSWERS:
                    errors.append(f"{rel_file} -> {topic_key}.{q_key}: đáp án 'A' không hợp lệ ({ans!r}).")
                else:
                    ans_idx = str(sorted(VALID_ANSWERS).index(ans) + 1)
                    if ans_idx not in q or not str(q[ans_idx]).strip():
                        errors.append(
                            f"{rel_file} -> {topic_key}.{q_key}: đáp án '{ans}' nhưng thiếu lựa chọn '{ans_idx}'."
                        )
                src_q += 1

        total_q += src_q
        declared = src.get("questionCount")
        if isinstance(declared, int) and declared != src_q:
            warnings.append(
                f"Nguồn '{sid}': questionCount khai báo là {declared}, thực tế đếm được {src_q}."
            )
        print(f"✓ {sid} ({rel_file}): {len(data)} chủ đề, {src_q} câu")

    for w in warnings:
        print(f"CẢNH BÁO: {w}")
    for e in errors:
        print(f"LỖI: {e}")

    print(f"\nTổng kết: {len(sources)} nguồn, {total_q} câu hỏi | {len(errors)} lỗi, {len(warnings)} cảnh báo.")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(validate())
