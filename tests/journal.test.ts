import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { journal, journalContents, journalNeighbours } from "../src/data";
import { getProduct } from "../src/config/site";
import { metaForPath, absoluteUrl } from "../src/config/seo";
import { generateRss } from "../scripts/generate-rss.mjs";

describe("journal data", () => {
  it("has unique slugs, authors and non-empty sections", () => {
    const slugs = journal.map((post) => post.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    for (const post of journal) {
      expect(post.author.name.length).toBeGreaterThan(0);
      expect(post.author.role.length).toBeGreaterThan(0);
      expect(post.sections.length).toBeGreaterThan(0);
      expect(post.intro.length).toBeGreaterThan(80);
      expect(post.imageAlt.length).toBeGreaterThan(20);

      const ids = post.sections.map((section) => section.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const section of post.sections) {
        expect(section.id).toMatch(/^[a-z0-9-]+$/);
        expect(section.paragraphs.length).toBeGreaterThan(0);
      }
    }
  });

  it("sorts newest first", () => {
    const dates = journal.map((post) => post.published);
    expect([...dates].sort((a, b) => b.localeCompare(a))).toEqual(dates);
  });

  it("derives reading time from the copy it actually prints", () => {
    for (const post of journal) {
      const words = [post.intro, ...post.sections.flatMap((s) => [s.heading, ...s.paragraphs])]
        .join(" ")
        .split(/\s+/)
        .filter(Boolean).length;
      expect(post.readingMinutes).toBe(Math.max(1, Math.round(words / 200)));
      expect(post.isLong).toBe(post.readingMinutes >= 3);
    }
  });

  it("only long pieces get a table of contents", () => {
    for (const post of journal) {
      expect(journalContents(post)).toEqual(post.isLong ? post.sections : []);
    }
  });

  it("links related watches that exist", () => {
    for (const post of journal) {
      expect(post.relatedWatches.length).toBeGreaterThanOrEqual(2);
      for (const slug of post.relatedWatches) {
        expect(getProduct(slug), `${post.slug} → ${slug}`).toBeDefined();
      }
    }
  });

  it("navigates previous (older) and next (newer) without wraparound", () => {
    journal.forEach((post, index) => {
      const { previous, next } = journalNeighbours(post.slug);
      expect(previous?.slug).toBe(journal[index + 1]?.slug);
      expect(next?.slug).toBe(journal[index - 1]?.slug);
    });
    expect(journalNeighbours(journal[0].slug).next).toBeUndefined();
    expect(journalNeighbours(journal[journal.length - 1].slug).previous).toBeUndefined();
  });

  it("keeps a canonical URL on each slug", () => {
    for (const post of journal) {
      const meta = metaForPath(`/journal/${post.slug}`);
      expect(meta.path).toBe(`/journal/${post.slug}`);
      expect(absoluteUrl(meta.path)).toBe(`https://horloge.watch/journal/${post.slug}`);
    }
  });
});

describe("RSS feed", () => {
  it("lists every essay at its canonical URL", async () => {
    await generateRss();
    const feed = await readFile(path.resolve(import.meta.dirname, "../public/rss.xml"), "utf8");

    expect(feed).toContain('<rss version="2.0"');
    expect(feed.match(/<item>/g)?.length).toBe(journal.length);

    for (const post of journal) {
      const url = `https://horloge.watch/journal/${post.slug}`;
      expect(feed).toContain(`<link>${url}</link>`);
      expect(feed).toContain(`<guid isPermaLink="true">${url}</guid>`);
    }
  });
});
