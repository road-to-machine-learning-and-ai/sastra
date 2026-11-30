"""Videos that come with news stories: only the story's own, only ones the page can play."""
import json

from lxml import html as lxml_html

from services import news_feed, news_store, news_summary
from services.news_video import page_videos, playable_video

YT = "https://www.youtube-nocookie.com/embed/8-_48Vjn1Xg"


def test_video_links_become_safe_players():
    for url in (
        "https://www.youtube.com/watch?v=8-_48Vjn1Xg&t=30",
        "https://youtu.be/8-_48Vjn1Xg",
        "https://www.youtube.com/embed/8-_48Vjn1Xg?feature=oembed",
        "//www.youtube.com/embed/8-_48Vjn1Xg",
        "https://m.youtube.com/shorts/8-_48Vjn1Xg",
        "https://www.youtube-nocookie.com/embed/8-_48Vjn1Xg",
    ):
        assert playable_video(url) == YT, url
    assert playable_video("https://vimeo.com/123456789") == "https://player.vimeo.com/video/123456789"
    assert playable_video("https://www.dailymotion.com/video/x8abcde") == "https://www.dailymotion.com/embed/video/x8abcde"
    assert playable_video("https://www.facebook.com/dapnews/videos/1234567890/") == (
        "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fdapnews%2Fvideos%2F1234567890%2F"
    )
    plugin = "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fx%2Fvideos%2F42%2F&width=500"
    assert playable_video(plugin) == "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fx%2Fvideos%2F42%2F"
    mp4 = "https://d3ayjbmlrrjm3o.cloudfront.net/wp-radiofreeasia/20261028/file_960x540-1600-v4.mp4"
    assert playable_video(mp4) == mp4


def test_playlists_widgets_and_unknown_players_are_dropped():
    for url in (
        "https://www.youtube.com/embed/videoseries?list=PLBwkmJMDp2atPfYxivZq_65JbvBKXqCxM",  # a channel playlist
        "https://www.youtube-nocookie.com/embed?listType=playlist&list=UUzRU3Iin5NUQapRRbB_iY-A",
        "https://www.youtube.com/channel/UCabc",
        "https://players.brightcove.net/665003303001/default/index.html?videoId=1",  # can't be embedded elsewhere
        "https://www.googletagmanager.com/ns.html?id=GTM-X",
        "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fevil.example%2Fvideos%2F1",
        "https://www.facebook.com/dapnews/posts/1",
        "https://cdn.example.org/live/stream.m3u8",  # needs a streaming player
        "http://cdn.example.org/clip.mp4",  # not https
        "javascript:alert(1)",
        "",
    ):
        assert playable_video(url) == "", url


RFA_ITEM = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<item>
  <title>Cambodian garment workers ask for higher wages</title>
  <link>https://www.rfa.org/khmer/news/wages/</link>
  <pubDate>Sun, 29 Nov 2026 07:00:00 GMT</pubDate>
  <media:content url="https://cdn.example.org/thumb.jpg" medium="image"/>
  <content:encoded><![CDATA[<video controls="true" poster="https://cdn.example.org/poster.jpg"><source src="https://d3ayjbmlrrjm3o.cloudfront.net/wp/clip.mp4" type="video/mp4"/></video>
    <p>Garment workers gathered on Sunday to ask for higher wages, a union leader said.</p>
    <iframe src="https://www.youtube.com/embed/8-_48Vjn1Xg" allowfullscreen></iframe>
    <iframe src="https://www.googletagmanager.com/ns.html?id=GTM-X"></iframe>]]></content:encoded>
</item>
</channel></rss>""".encode()


def test_feed_items_keep_their_videos():
    story = news_feed.parse_feed(RFA_ITEM, "Cambodia", "", source_name="RFA Khmer")[0]
    assert story["videos"] == ["https://d3ayjbmlrrjm3o.cloudfront.net/wp/clip.mp4", YT]
    assert story["image_url"] == "https://cdn.example.org/thumb.jpg"


def _page(body: str, head: str = "") -> object:
    return lxml_html.fromstring(f"<html><head>{head}</head><body>{body}</body></html>")


def test_only_the_articles_own_videos_are_taken_from_its_page():
    sidebar = '<div class="textwidget"><iframe src="https://www.youtube.com/embed/AAAAAAAAAAA"></iframe></div>'
    # A page with an <article>: videos in it count, the sidebar's don't.
    doc = _page(f'<article><p>Text</p><iframe data-src="https://www.youtube.com/embed/8-_48Vjn1Xg"></iframe></article>{sidebar}')
    assert page_videos(doc) == [YT]
    # WordPress embed blocks count wherever the theme puts them (VOD Khmer has no <article>);
    # the site-wide playlist doesn't.
    doc = _page(
        '<div class="elementor-widget-container"><figure class="wp-block-embed is-type-video">'
        '<div class="wp-block-embed__wrapper"><iframe src="https://www.youtube.com/embed/8-_48Vjn1Xg?feature=oembed"></iframe></div></figure></div>'
        '<div class="elementor-shortcode"><iframe src="https://www.youtube-nocookie.com/embed?listType=playlist&amp;list=UUzRU3Iin5NUQapRRbB_iY-A"></iframe></div>'
        + sidebar
    )
    assert page_videos(doc) == [YT]
    assert page_videos(_page(sidebar)) == []


def test_videos_declared_by_the_page():
    ld = {"@context": "https://schema.org", "@type": "NewsArticle", "video": {
        "@type": "VideoObject", "name": "Strikes in Yemen",
        "embedUrl": "https://players.brightcove.net/665003303001/default/index.html?videoId=1",
        "contentUrl": "https://ajmn-aje-vod.akamaized.net/media/main.mp4"}}
    doc = _page("<p>Text</p>", f'<script type="application/ld+json">{json.dumps(ld)}</script>'
                '<meta property="og:video:secure_url" content="https://vimeo.com/123456789">')
    assert page_videos(doc) == ["https://player.vimeo.com/video/123456789", "https://ajmn-aje-vod.akamaized.net/media/main.mp4"]
    # Broken JSON-LD is ignored.
    assert page_videos(_page("<p>x</p>", '<script type="application/ld+json">{oops</script>')) == []


def test_a_video_page_with_little_text_keeps_its_video(monkeypatch):
    page = (b'<html><head><meta property="og:video" content="https://youtu.be/8-_48Vjn1Xg"></head>'
            b"<body><article><p>Short caption.</p></article></body></html>")

    class Resp:
        headers = {"content-type": "text/html"}
        content = page
        url = "https://www.vodkhmer.news/2026/11/29/clip/"

        def raise_for_status(self):
            pass

    class Client:
        def __init__(self, **_):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def get(self, *_a, **_k):
            return Resp()

    monkeypatch.setattr("services.url_guard.safe_client", Client)
    assert news_summary.fetch_article("https://www.vodkhmer.news/2026/11/29/clip/") == {"text": "", "image_url": "", "videos": [YT]}


def test_stored_videos_tolerate_bad_values():
    class Row:
        videos = "not json"

    assert news_store.stored_videos(Row()) == []
    Row.videos = json.dumps([YT, 5])
    assert news_store.stored_videos(Row()) == [YT]
