import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../store";
import { setResponseLanguage } from "../chat/chatSlice";
import { setPanelOpen } from "../agent/agentSlice";
import { SidebarControlContext } from "../../lib/sidebarControl";
import NewsPanel from "./NewsPanel";

const STORY = {
  id: "a".repeat(64),
  title: "អាណាព្យាបាលសិស្សស្រីរងគ្រោះ ស្នើសាលាចាត់វិធានការ",
  url: "https://www.kampucheathmey.com/security/1221129",
  source: "Kampuchea Thmey",
  published_at: new Date().toISOString(),
  region: "Cambodia",
  sector: "education",
  language: "km",
};
const OTHER = { ...STORY, id: "b".repeat(64), url: "https://postkhmer.com/x", source: "Post Khmer", title: "សិស្សស្រីរងរបួស នៅវិទ្យាល័យ" };
const SUMMARY = {
  summary: "A 15-year-old student was beaten by classmates.",
  headline: "Guardian of injured student asks school to act",
  gist: "A 15-year-old student was beaten by classmates, and her guardian asked the school to act.",
  points: [{ text: "The family sent her to Vietnam for treatment.", quote: "ក្រុមគ្រួសារបានបញ្ជូននាងទៅព្យាបាលនៅប្រទេសវៀតណាម" }],
  checked: true,
  basis: "article",
  article_url: "https://www.kampucheathmey.com/security/1221129",
  image_url: "https://media.example/photo.png",
  source_language: "km",
  language: "en",
  related: [OTHER],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Each test uses its own story id: the panel keeps fetched summaries for the session.
let nextId = 0;

function renderPanel(summary: object, extraStories: object[] = [], storyFields: object = {}) {
  const story = { ...STORY, ...storyFields, id: String(++nextId).padStart(64, "0") };
  vi.stubGlobal("fetch", async (url: string) => {
    const body = url.includes("/summary") ? summary : { fetched_at: new Date().toISOString(), stories: [...extraStories, story, OTHER] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  const store = makeStore();
  store.dispatch(setResponseLanguage("en"));
  store.dispatch(setPanelOpen(true));
  return render(
    <Provider store={store}>
      <SidebarControlContext.Provider value={{ collapsed: true, toggle: () => {} }}>
        <NewsPanel sidebarCollapsed />
      </SidebarControlContext.Provider>
    </Provider>,
  );
}

describe("news summary", () => {
  it("shows a translated headline, a gist and key points that trace back to the article", async () => {
    const { container } = renderPanel(SUMMARY);
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);

    expect(await screen.findByText(SUMMARY.gist)).toBeTruthy();
    expect(screen.getByText(SUMMARY.headline)).toBeTruthy();
    expect(screen.getByText("Translation")).toBeTruthy();
    expect(screen.getByText(SUMMARY.points[0].text)).toBeTruthy();

    // Sources are one click away.
    expect(screen.queryByText(/ក្រុមគ្រួសារបានបញ្ជូន/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show where each point comes from" }));
    expect(screen.getByText(/ក្រុមគ្រួសារបានបញ្ជូន/)).toBeTruthy();

    // Says what the summary is based on, that it was translated, and that AI can be wrong.
    expect(screen.getByText(/Summarized by AI from the full article on kampucheathmey\.com\./)).toBeTruthy();
    expect(screen.getByText(/Translated from Khmer\./)).toBeTruthy();
    expect(screen.getByText(/AI can make mistakes/)).toBeTruthy();
    expect(screen.queryByText(/couldn't be matched/)).toBeNull();

    // The article's own photo, credited; no stock picture.
    expect(screen.getByText("Photo: Kampuchea Thmey")).toBeTruthy();
    const images = [...container.querySelectorAll("figure img")].map((img) => img.getAttribute("src"));
    expect(images).toEqual(["https://media.example/photo.png"]);

    // Other outlets covering the same story.
    expect(screen.getByText("Also reported by")).toBeTruthy();
    const alsoReported = screen.getByRole("region", { name: "Also reported by" });
    expect(within(alsoReported).getByRole("button", { name: /Post Khmer/ })).toBeTruthy();
    // Not suggested again under Related News.
    expect(screen.queryByRole("heading", { name: "Related News" })).toBeNull();
  });

  it("warns when the summary couldn't be fully matched to the article", async () => {
    renderPanel({ ...SUMMARY, checked: false, related: [], image_url: "" });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    expect(await screen.findByText(/couldn't be matched to the article text/)).toBeTruthy();
  });

  it("is honest when only the headline could be read", async () => {
    renderPanel({ ...SUMMARY, basis: "headline", gist: "", summary: "", points: [], headline: "", related: [], image_url: "", article_url: "" });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    expect(await screen.findByText(/This article couldn't be opened, so there's no AI summary\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Read the original article" }).getAttribute("href")).toBe(STORY.url);
    expect(screen.queryByText("Key points")).toBeNull();
    expect(screen.queryByText(/Translated from/)).toBeNull();
    expect(screen.queryByText(/AI can make mistakes/)).toBeNull();
  });

  it("plays the story's own video in place of its photo", async () => {
    const youtube = "https://www.youtube-nocookie.com/embed/8-_48Vjn1Xg";
    const { container } = renderPanel({ ...SUMMARY, related: [], videos: [youtube, "https://cdn.example.org/clip.mp4"] }, [], { has_video: true });
    expect((await screen.findAllByText("Video")).length).toBeGreaterThan(0); // the card says it has a video
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    await screen.findByText(SUMMARY.gist);

    const frame = container.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(youtube);
    expect(frame?.getAttribute("sandbox")).toContain("allow-scripts");
    expect(screen.getByText("Video: Kampuchea Thmey")).toBeTruthy();
    expect(screen.queryByText("Photo: Kampuchea Thmey")).toBeNull();
    // A second video plays with the browser's own player, under the summary.
    expect(screen.getByText("More videos from the article")).toBeTruthy();
    expect(container.querySelector("video")?.getAttribute("src")).toBe("https://cdn.example.org/clip.mp4");
  });

  it("never embeds a player it doesn't know", async () => {
    const { container } = renderPanel({
      ...SUMMARY, related: [],
      videos: ["https://evil.example/embed/x", "javascript:alert(1)", "http://cdn.example.org/clip.mp4", "https://www.youtube.com/embed/8-_48Vjn1Xg"],
    });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    await screen.findByText(SUMMARY.gist);
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(screen.getByText("Photo: Kampuchea Thmey")).toBeTruthy(); // the photo stays
  });

  it("shows each story's own photo, and the artwork when there's none or it won't load", async () => {
    const photo = "https://www.kampucheathmey.com/photo.jpg";
    const { container } = renderPanel(SUMMARY, [], { image_url: photo });
    await screen.findAllByRole("button", { name: /Read details/ });
    const own = container.querySelector(`img[src="${photo}"]`);
    expect(own?.getAttribute("referrerpolicy")).toBe("no-referrer");
    // The other story has no photo of its own: it keeps the section's artwork.
    expect([...container.querySelectorAll("img")].some((img) => img.getAttribute("src")?.startsWith("/images/cards/"))).toBe(true);
    fireEvent.error(own!);
    expect(container.querySelector(`img[src="${photo}"]`)).toBeNull();
  });

  it("never loads a photo over plain http", async () => {
    const { container } = renderPanel(SUMMARY, [], { image_url: "http://insecure.example/photo.jpg" });
    await screen.findAllByRole("button", { name: /Read details/ });
    expect(container.querySelector('img[src^="http://"]')).toBeNull();
  });

  it("shows the card's photo on the story's page straight away", async () => {
    const photo = "https://www.kampucheathmey.com/photo.jpg";
    const { container } = renderPanel({ ...SUMMARY, image_url: "", related: [] }, [], { image_url: photo });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    await screen.findByText(SUMMARY.gist);
    expect([...container.querySelectorAll("figure img")].map((img) => img.getAttribute("src"))).toEqual([photo]);
    expect(screen.getByText("Photo: Kampuchea Thmey")).toBeTruthy();
  });

  it("gives a story its own page: the list's filters go, and the photo sits beside the headline", async () => {
    const photo = "https://www.kampucheathmey.com/photo.jpg";
    renderPanel({ ...SUMMARY, related: [] }, [], { image_url: photo });
    await screen.findAllByRole("button", { name: /Read details/ });
    expect(screen.getByRole("group", { name: "News categories" })).toBeTruthy();
    expect(screen.getByText(/Refreshes every 15 minutes/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: /Read details/ })[0]);
    const headline = await screen.findByRole("heading", { level: 1, name: STORY.title });
    expect(screen.queryByRole("group", { name: "News categories" })).toBeNull(); // they filter the list, not a story
    expect(screen.queryByText(/Refreshes every 15 minutes/)).toBeNull();
    // Photo (40%) beside the headline and actions (60%) on wide screens.
    const top = headline.closest("article")!;
    expect(top.className).toContain("lg:grid-cols-[2fr_3fr]");
    expect(top.querySelector(`figure img[src="${photo}"]`)).toBeTruthy();
    expect(headline.className).toContain("leading-[1.6]"); // room for Khmer vowels and subscripts

    fireEvent.click(screen.getByRole("button", { name: "Back to News" }));
    expect(await screen.findByRole("group", { name: "News categories" })).toBeTruthy();
  });

  it("opens on the AI summary, and shows the article's opening with a way to read the rest", async () => {
    const opening = "ក្រុមគ្រួសារបានបញ្ជូននាងទៅព្យាបាលនៅប្រទេសវៀតណាម។\n\nសាលាបានសន្យាថានឹងចាត់វិធានការ។";
    renderPanel({ ...SUMMARY, related: [], opening });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    const summaryTab = await screen.findByRole("tab", { name: "AI Summary" });
    expect(summaryTab.getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByText(SUMMARY.gist)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Full Article" }));
    expect(screen.getByText("ក្រុមគ្រួសារបានបញ្ជូននាងទៅព្យាបាលនៅប្រទេសវៀតណាម។")).toBeTruthy();
    expect(screen.getByText("សាលាបានសន្យាថានឹងចាត់វិធានការ។")).toBeTruthy(); // one paragraph each
    expect(screen.getByText(/This is the beginning of the article/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Continue reading on Kampuchea Thmey/ }).getAttribute("href")).toBe(SUMMARY.article_url);
    expect(screen.queryByText(SUMMARY.gist)).toBeNull();
  });

  it("says so when there's no article text to show", async () => {
    renderPanel({ ...SUMMARY, related: [], opening: "" });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    fireEvent.click(await screen.findByRole("tab", { name: "Full Article" }));
    expect(await screen.findByText(/The article's text isn't available here/)).toBeTruthy();
  });

  it("asks AI, reads the original, bookmarks and shares from the top of the story", async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, share });
    const asked: string[] = [];
    const listener = (e: Event) => asked.push((e as CustomEvent).detail.prompt);
    window.addEventListener("cambo-ask", listener);
    renderPanel({ ...SUMMARY, related: [] });
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    await screen.findByText(SUMMARY.gist);

    expect(screen.getByRole("link", { name: "Read original" }).getAttribute("href")).toBe(SUMMARY.article_url);
    const bookmark = screen.getByRole("button", { name: "Bookmark story" });
    fireEvent.click(bookmark);
    expect(screen.getByRole("button", { name: "Remove bookmark" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: STORY.title, url: SUMMARY.article_url }));
    fireEvent.click(screen.getByRole("button", { name: "Ask AI about this news" }));
    await waitFor(() => expect(asked.length).toBe(1));
    window.removeEventListener("cambo-ask", listener);
  });

  it("suggests related news from the same category, never the open story, with a way to see them all", async () => {
    const story = (n: number, sector: string, extra: object = {}) => ({
      ...STORY, id: String(n).repeat(64).slice(0, 64), url: `https://news.example/${n}`, title: `ព័ត៌មានទី ${n} ${sector}`,
      source: `Paper ${n}`, sector, published_at: new Date(Date.now() - n * 60_000).toISOString(), ...extra,
    });
    const others = [story(1, "sports"), story(2, "education", { excerpt: "សេចក្ដីសង្ខេបខ្លី" }), story(3, "health"), story(4, "education"), story(5, "culture"), story(6, "education")];
    renderPanel({ ...SUMMARY, related: [] }, others);
    fireEvent.click((await screen.findAllByRole("button", { name: /Read details/ }))[0]);
    expect(await screen.findByRole("heading", { level: 1, name: STORY.title })).toBeTruthy();
    const section = (await screen.findByRole("heading", { name: "Related News" })).closest("section")!;
    const cards = within(section).getAllByRole("button").filter((b) => b.querySelector("h3"));
    const titles = cards.map((c) => c.querySelector("h3")!.textContent);
    // Same category (education) first, newest first: the other Kampuchea Thmey story, then 2, 4, 6.
    expect(titles).toEqual([OTHER.title, "ព័ត៌មានទី 2 education", "ព័ត៌មានទី 4 education", "ព័ត៌មានទី 6 education"]);
    expect(titles).not.toContain(STORY.title);
    expect(within(section).getByText("សេចក្ដីសង្ខេបខ្លី")).toBeTruthy(); // the publisher's description

    // A card opens its story.
    fireEvent.click(cards[1]);
    expect(await screen.findByRole("heading", { level: 1, name: "ព័ត៌មានទី 2 education" })).toBeTruthy();

    // "View all" goes back to the list, filtered to the category.
    fireEvent.click(screen.getByRole("button", { name: /View all/ }));
    const education = await screen.findByRole("button", { name: "Education" });
    expect(education.getAttribute("aria-pressed")).toBe("true");
  });

  it("features the newest story that has a summary, not a headline-only one", async () => {
    const headlineOnly = {
      ...STORY,
      id: "c".repeat(64),
      title: "Headline-only story from a news aggregator",
      url: "https://news.google.com/rss/articles/abc",
      source: "Some Paper",
      language: "en",
      published_at: new Date(Date.now() + 60_000).toISOString(),
      readable: false,
    };
    renderPanel(SUMMARY, [headlineOnly]);
    expect(await screen.findByRole("heading", { level: 2, name: STORY.title })).toBeTruthy();
    // The headline-only story is still listed, in time order.
    expect(screen.getByRole("heading", { level: 3, name: headlineOnly.title })).toBeTruthy();
  });
});
