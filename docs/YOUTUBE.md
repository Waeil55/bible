# YouTube in Ask Holy Bible (Task1 §13–§15)

Checked 2026-10-28 against Google's documentation (sources at the end).

## What the app does

- **Each church connects its own existing channel.** The pastor pastes the channel address (`…/channel/UC…`) in
  *Manage church*; the platform owner opens the channel and approves it in the owner console. Nobody can attach a
  channel to a church on their own (D3, D6). No YouTube password or OAuth token is ever stored.
- **Streaming is done in YouTube Studio as usual** (schedule, go live, end). This is the simplest workflow and needs no
  special permission from Google. Within 15 minutes the church page shows *Live now* or *Upcoming*; the pastor can
  press *Check for new videos now* (at most every 2 minutes).
- **Members watch inside the app** through YouTube's official embedded player (no autoplay; nothing plays until the
  reader presses play). When a stream ends, its recording appears as a video if YouTube keeps it; deleted or private
  videos disappear from the app at the next check.
- **Videos and Shorts** of every approved channel appear in the church's *Videos* tab and in *Discover*. Teachers and
  pastors can also post any YouTube link (a sermon, a conference, a Short) into their church's feed.

## How the sync stays inside the quota

Every 15 minutes, for each church with an approved channel:
1. the channel's public **RSS feed** (no API, no quota) lists its latest 15 videos and streams;
2. with a **YouTube Data API key**, `videos.list` (1 unit for up to 50 videos) is asked only about *new* videos and
   about streams that are *upcoming or live* — so most runs cost 0 units.

Worst case for 1,000 churches each with something new every run: 1,000 units per run; in practice a few hundred a
day. The default quota is 10,000 units a day; the sync stops using the API at 9,000 and when YouTube reports the quota
exhausted (it then shows videos from the feed only until the next day). Pages never call YouTube: they read the stored
copy, so readers opening a church page cost no quota.

**Without an API key** (today): videos and Shorts still appear (RSS); the live state is not known, so the church page
offers the channel's own live page (`embed/live_stream?channel=…`), which plays the current stream when there is one.

### To enable live detection (the owner, once)
1. Google Cloud console → project **askholybible** → *APIs & Services* → enable **YouTube Data API v3**.
2. *Credentials* → *Create credentials* → *API key*; restrict it to **YouTube Data API v3** only.
3. In the app: **Owner → Settings → Service keys → YouTube Data API**, paste the key, Save. The server checks it with
   YouTube first and stores it where only the functions can read it (`private/serviceKeys`). (The older way still works:
   `YOUTUBE_API_KEY=…` in `firebase/functions/.env.askholybible` and a functions deploy; a key saved in the app wins.)

## What YouTube does not allow, or the app does not do

- **Uploading videos from the app** to a church's channel needs OAuth with the `youtube.upload` scope; for a public app
  Google requires an **API audit**, and videos uploaded by unverified projects are locked private. `videos.insert` is
  also limited to 100 calls a day by default. So uploads stay in YouTube itself (the YouTube app or Studio), and the
  app shares the link. This avoids any paid video hosting.
- **Creating channels or broadcasts for churches** needs each channel owner's OAuth consent; the app does not do it.
- **Monetization:** ads on embedded videos are YouTube's and the **video owner's** (the church, if its channel is in
  the YouTube Partner Program). **Ask Holy Bible earns nothing from them**, cannot turn those ads off or share in
  them, and promises no revenue. View counts shown by YouTube are YouTube's; the app does not count its own views.

## Sources
- [YouTube Data API quota costs](https://developers.google.com/youtube/v3/determine_quota_cost)
- [Ads on embedded videos](https://support.google.com/youtube/answer/132596)
- [YouTube API Services audit and quota extension](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
