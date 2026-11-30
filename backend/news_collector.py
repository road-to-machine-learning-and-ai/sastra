"""Collect source-linked news every hour into PostgreSQL and optionally S3.

Run once with python -m news_collector --once, or leave running to collect
on startup and at the start of each hour. S3 uses boto3's credential chain.
After each collection it reads new articles and writes their summaries in
NEWS_PREPARE_LANGUAGES ahead of time (needs GEMINI_API_KEY).
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import logging
import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import boto3
from botocore.exceptions import ClientError

from config import settings
from services.news_feed import collect_stories
from services.news_store import save_stories
from services.news_summary import forget_old_articles, prepare_recent
from database.models import Base
from database.session import engine, sync_column_types

logger = logging.getLogger("sastra.news_collector")
LOCAL_ZONE = ZoneInfo("Asia/Phnom_Penh")
SCHEMA_VERSION = 1


def build_archive(stories: list[dict], collected_at: datetime) -> tuple[bytes, dict]:
    date = collected_at.astimezone(LOCAL_ZONE).date().isoformat()
    records = [
        {
            "schema_version": SCHEMA_VERSION,
            "collection_date": date,
            "collection_hour": collected_at.astimezone(LOCAL_ZONE).strftime("%H"),
            "collected_at": collected_at.isoformat(),
            "source_type": "news_rss_headline",
            "training_use": "review_required",
            # Article text is only for writing summaries; the archive keeps headline metadata.
            **{key: value for key, value in story.items() if key != "article_text"},
        }
        for story in stories
    ]
    body = ("\n".join(json.dumps(record, ensure_ascii=False, sort_keys=True) for record in records) + "\n").encode("utf-8")
    manifest = {
        "schema_version": SCHEMA_VERSION,
        "collection_date": date,
        "collection_hour": collected_at.astimezone(LOCAL_ZONE).strftime("%H"),
        "collected_at": collected_at.isoformat(),
        "record_count": len(records),
        "cambodia_count": sum(story["region"] == "Cambodia" for story in stories),
        "world_count": sum(story["region"] == "World" for story in stories),
        "sha256": hashlib.sha256(body).hexdigest(),
        "contents": "Headline metadata and source URLs; no full article text",
    }
    return body, manifest


def upload_archive(bucket: str, prefix: str, body: bytes, manifest: dict, region: str) -> str:
    client = boto3.client("s3", region_name=region)
    day = manifest["collection_date"]
    base_key = f"{prefix.strip('/')}/date={day}/hour={manifest['collection_hour']}"
    data_key = f"{base_key}/headlines.jsonl"
    manifest_key = f"{base_key}/manifest.json"
    try:
        client.head_object(Bucket=bucket, Key=manifest_key)
        logger.info("Archive already exists: s3://%s/%s", bucket, manifest_key)
        return data_key
    except ClientError as error:
        code = str(error.response.get("Error", {}).get("Code", ""))
        if code not in {"404", "NoSuchKey", "NotFound"}:
            raise
    client.put_object(Bucket=bucket, Key=data_key, Body=body, ContentType="application/x-ndjson")
    client.put_object(
        Bucket=bucket,
        Key=manifest_key,
        Body=json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"),
        ContentType="application/json",
    )
    logger.info("Archived %d headlines to s3://%s/%s", manifest["record_count"], bucket, data_key)
    return data_key


async def collect_once(bucket: str, prefix: str, region: str, dry_run: bool = False) -> dict:
    stories = await collect_stories()
    if not stories:
        raise RuntimeError("No news headlines were returned; archive was not written.")
    collected_at = datetime.now(timezone.utc)
    body, manifest = build_archive(stories, collected_at)
    if dry_run:
        logger.info("Dry run: %s", manifest)
    else:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
            await sync_column_types(connection)
        inserted = await save_stories(stories, collected_at)
        logger.info("Fetched %d headlines; %d new records saved in PostgreSQL", len(stories), inserted)
        if bucket:
            await asyncio.to_thread(upload_archive, bucket, prefix, body, manifest, region)
        await prepare()
    return manifest


def prepare_languages() -> list[str]:
    languages = [l.strip() for l in settings.news_prepare_languages.split(",") if l.strip()]
    if languages and not settings.gemini_key_list:
        logger.info("No GEMINI_API_KEY: summaries will be written when readers open stories.")
        return []
    return languages


async def prepare() -> None:
    """Read new articles and write their summaries ahead of time. A failure here never loses
    the collection: readers still get summaries, just written when they open a story."""
    try:
        counts = await prepare_recent(prepare_languages())
        logger.info(
            "Prepared stories: %d articles read, %d unreadable, %d summaries written, %d failed",
            counts["read"], counts["unreadable"], counts["summarized"], counts["failed"],
        )
        await forget_old_articles()
    except Exception:
        logger.exception("Preparing news summaries failed")


async def run_hourly(bucket: str, prefix: str, region: str) -> None:
    while True:
        try:
            await collect_once(bucket, prefix, region)
        except Exception:
            logger.exception("Hourly news collection failed")
        now = datetime.now(LOCAL_ZONE)
        next_run = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        await asyncio.sleep(max(60, (next_run - now).total_seconds()))


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect news hourly into PostgreSQL and optional S3")
    parser.add_argument("--once", action="store_true", help="Run one collection and exit")
    parser.add_argument("--dry-run", action="store_true", help="Fetch and validate without uploading")
    args = parser.parse_args()
    bucket = os.environ.get("NEWS_ARCHIVE_BUCKET", "").strip()
    prefix = os.environ.get("NEWS_ARCHIVE_PREFIX", "sastra/news/v1").strip()
    region = os.environ.get("AWS_REGION", "ap-southeast-1").strip()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if args.once or args.dry_run:
        asyncio.run(collect_once(bucket, prefix, region, dry_run=args.dry_run))
    else:
        asyncio.run(run_hourly(bucket, prefix, region))


if __name__ == "__main__":
    main()
