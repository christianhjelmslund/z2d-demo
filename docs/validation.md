# Bolo validation: user side and business side

Research done 2026-12-12. Every number below links to a page that was opened and read, unless it is marked **unverified** (search snippet only, or the page could not be read). Numbers in brackets like [3] refer to the sources list at the end.

## Verdict

**For Bolo**
1. Asking people inside the product gets far more answers than email: in-app surveys get 26–36% response vs 3.24% for email across 25M invites [1][2]. In-product invites are the strongest channel we have.
2. Research is understaffed: 63% name time and bandwidth as their top research problem [12], fewer than 1 researcher per 14 PMs [10], and 39% say PMs already run research [13]. That is the buyer.
3. Buyers are paying for AI interviews now: Listen Labs reached eight-figure ARR and a $500M valuation nine months after launch [16]; Outset has raised $131M [17].

**Against Bolo, or biggest risks**
1. Crowded, well-funded category: Listen ($100M raised), Outset ($131M), Conveo, Strella, plus Maze and Sprig with in-product reach [16][17][19][20][21]. "In-product AI interview" has to be a wedge, not a nice-to-have.
2. The mic: no source gives a baseline mic-denial rate, so the "about a third" figure is **unverified**. What is known is that prompt design moves outcomes a lot (Zoom cut mic/camera failures 46.9% [6]), and 41% of voice-assistant users already fear being recorded [9].
3. Low traffic and length: web intercepts can be as low as 3.65% [3], and drop-off rises after about 7–9 minutes [7][8], so "10 minutes" is at the edge of what people finish.

**One experiment:** on one real feature with ≥2,000 weekly users, A/B the invite: voice-first vs clicks-only (mic offered later), same reward, same 6–8 min task set. Measure invite→consent, consent→mic grant, and completion. This settles both the mic-cost figure and whether volume is enough for one study per week.

## 1. User side (participants)

### Response rate: in-product vs email vs panel

| Claim | Number | Source | Date |
|---|---|---|---|
| Average in-app survey response rate (1,382 surveys, 50M views) | 27.52%; web apps 26.48%, mobile 36.14% | Refiner [1] | updated Nov 2026 (2025 data) |
| In-app vs email response (600 brands, 25M invites) | in-app 32.34% vs email 3.24% | Retently [2] | Mar 2026 |
| Channel benchmarks on SurveyMonkey | email 49.17% (opted-in lists), mobile SDK 34.37%, web link 29.95%, popup/web intercept 3.65%, audience panel 91.61% | SurveyMonkey [3] | Jul 2026 |
| Older in-app mobile benchmark (~1,000 apps) | 13% | Apptentive/Alchemer [4] | 2016 data |

Read: in-app beats cold email by roughly 10x, but definitions differ (Refiner counts one answered question). SurveyMonkey's web popup figure (3.65%) is the closest match to an unsolicited web invite and is the realistic floor. Panels have high response but cost money per head.

### Mic or camera permission drop-off

| Claim | Number | Source | Date |
|---|---|---|---|
| Google Meet pre-prompt redesign raised share allowing mic+camera on first join | +14% (relative or points not stated) | web.dev [5] | launched mid-2023 |
| Zoom: failures incl. dismissed mic/camera prompt after Chrome `<permission>` element | −46.9% | Chrome blog [6] | Jun 2025 |
| Baseline share of users who deny a mic prompt | **not found; "about a third" is unverified** | — | — |

Read: no public baseline. Both vendor studies show the wording and timing of the ask change grant rates a lot, so Bolo should explain the mic before the browser prompt and keep clicks-only as the default fallback.

### Incentives

| Claim | Number | Source | Date |
|---|---|---|---|
| Meta-analysis of 46 RCTs: money raises response more than vouchers or lotteries | RR 1.25 money vs 1.19 voucher vs 1.12 lottery | PLOS ONE meta-analysis [22] — **unverified** (page blocked by captcha; snippet only) | 2023 |
| Prepaid incentives in phone/face-to-face surveys (39 experiments) | +19.1 points on average | Singer et al. 1999 [23] — **unverified** (PDF unreadable) | 1999 |
| Average remote moderated B2B incentive per study | $100; sessions under 30 min average $70 | User Interviews (~20,000 projects) [15] | Jan 2025 |

Read: money works, cash beats lotteries. For Bolo, a small guaranteed reward (credit, discount) should beat a prize draw; amounts can be far below the $70–100 paid for scheduled interviews.

### AI interviewer vs human: candor

| Claim | Number | Source | Date |
|---|---|---|---|
| Faceless audio interviewer vs human-like agent vs human (158 students) | disclosure significantly higher with faceless audio; no difference agent vs human | Pickard & Roster, Computers in Human Behavior [24] | Apr 2020 |
| AI-led vs human-led chat interviews (RCT, 41 students) | no significant difference in specificity; AI got ~65% more text per interview; 5 of 20 AI participants skipped questions vs 0 of 21 | arXiv 2610.23149 [25] | Oct 2026 |
| AI vs human conversational interviews (11 interviews) | similar clarity; AI answers longer (52 vs 33 words); AI rated less interesting, less likely to repeat | arXiv 2410.01824 [26] | Sep 2024 |

Read: evidence says "about as good, not clearly more candid", and all samples are small and student-based. The 2020 result (no face → more disclosure) supports a voice-only, faceless interviewer.

### Session length and drop-off

| Claim | Number | Source | Date |
|---|---|---|---|
| Abandon rate rises after 7–8 minutes (~100k surveys) | completion drops 5–20% | SurveyMonkey [7] | undated |
| Point of "drastic" drop-off | 12 min desktop, 9 min mobile | Qualtrics [8] | Jun 2025 |

Read: no minute-by-minute public curve found. Design for 6–8 minutes and let people stop early with partial data kept.

### Privacy: recording and voice

| Claim | Number | Source | Date |
|---|---|---|---|
| Voice-assistant users worried device is listening or recording | 41%; 52% worried data not secure | Microsoft report via TechCrunch [9] | Apr 2019 |
| Consumers uncomfortable specifically with product session recording | **not found** | — | — |

## 2. Business side (buyers)

### Market size

| Claim | Number | Source | Date |
|---|---|---|---|
| UX research software market | $470.3M (2025) → $1,247.6M (2034), 11.6% CAGR | Fortune Business Insights [14] | updated Nov 2026 |

Read: a small software market. Listen and Outset pitch against the much larger market-research budget, which is where the money is.

### Companies without researchers, PM-to-researcher ratio

| Claim | Number | Source | Date |
|---|---|---|---|
| Per designer: engineers, PMs, researchers | 18 engineers, 14 PMs, <1 researcher | Forrester [10] | Jul 2023 |
| Typical researcher:designer:developer | 1:5:50 (557 respondents) | NN/g [11] | Nov 2020 |
| Researchers reporting zero dedicated UXRs at their company | ~14% (2025), 6% (2022), 19% (2019) | User Interviews, 485 researchers [27] | Sep 2025 |
| PMs conducting user research | 39% of respondents | Maze 2026, ~500 respondents [13] | Mar 2026 |

Read: the 14% is from a survey of researchers, so it undercounts companies with no researcher at all. That count was not found.

### Cost and lead time: moderated vs unmoderated

| Claim | Number | Source | Date |
|---|---|---|---|
| Recruiting effort per participant | 1.15 work hours; 10.6% no-show (NN/g figure cited) | User Interviews [28] | Jun 2023 |
| Incentive per remote moderated session | ~$100 B2B; unmoderated $50–100/hr | User Interviews [15] | Jan 2025 |
| Median research project length (300 UXRs) | 42 days; evaluative 28 days; 22.4% say not enough time | dscout [18] | Dec 2021 |
| UserTesting revenue, showing what unmoderated testing earns | $142.8M for 9 months 2022 | SEC 10-Q [29] | Nov 2022 |

Read: a 5-user moderated round costs about 6 recruiting hours, ~$500 in incentives, and weeks of calendar time before analysis. Bolo's pitch is days and near-zero recruiting.

### Competitors: pricing and traction

| Company | Traction | Pricing | Source | Date |
|---|---|---|---|---|
| Listen Labs | $69M Series B, $500M valuation, $100M total; eight-figure ARR, 1M+ interviews | not public (pricing page 404) | VentureBeat [16] | Jan 2026 |
| Outset | $80M Series C, $131M total; Figma, Dropbox, HubSpot strategic | custom, talk to sales | Research Live [17]; outset.ai/pricing | Dec 2026 |
| Conveo | $5.3M seed (YC); $50M Series A **unverified** | — | Tech.eu [19] | Mar 2025 |
| Strella | $14M Series A (Bessemer); customers Amazon, Chobani | — | Built In [20] | Oct 2025 |
| Sprig | $30M round, $90M total | — | TechCrunch [21] | Aug 2022 |
| UserTesting (+UserZoom) | taken private for ~$1.3B | — | Thoma Bravo [30] | Oct 2022 |
| Maze | — | Free plan (1 study/mo) or Enterprise custom; AI moderator is an enterprise add-on | maze.co/pricing [31] | Dec 2026 |

Read: nobody publishes AI-interview prices; it is sold enterprise-first. A self-serve, script-tag product with public pricing for PMs is open ground.

### Do teams skip research?

| Claim | Number | Source | Date |
|---|---|---|---|
| Time and bandwidth are the top challenge | 63% of 800 respondents | Maze 2025 [12] | Jan 2025 |
| Demand for research increased | 55% (2025) → 66% (2026) | Maze [12][13] | Mar 2026 |
| Share of decisions made without research | **not found** | — | — |

## Sources

1. Refiner, In-app survey response rates — https://refiner.io/blog/in-app-survey-response-rates
2. Retently, Survey response rate study — https://retently.com/blog/survey-response-rate-study/
3. SurveyMonkey, Response rate benchmarks — https://uk.surveymonkey.com/learn/survey-best-practices/survey-response-rate-benchmarks/
4. Alchemer/Apptentive, Mobile survey response rates — https://www.alchemer.com/?p=19198
5. web.dev, Google Meet permissions case study — https://web.dev/case-studies/google-meet-permissions-best-practices
6. Chrome for Developers, Rethinking web permissions — https://developer.chrome.com/blog/rethinking-web-permissions
7. SurveyMonkey, Survey completion times — https://www.surveymonkey.com/curiosity/survey_completion_times
8. Qualtrics, 4 tips for preventing drop-offs — https://www.qualtrics.com/blog/4-tips-for-preventing-drop-offs-in-surveys/
9. TechCrunch, 41% of voice assistant users have privacy concerns — https://techcrunch.com/2019/04/24/41-of-voice-assistant-users-have-concerns-about-trust-and-privacy-report-finds
10. Forrester, Team ratios sabotage customer obsession — https://www.forrester.com/report/team-ratios-sabotage-customer-obsession/RES179609
11. NN/g, UX-to-developer ratios — https://www.nngroup.com/articles/ux-developer-ratio/
12. Maze, Future of User Research 2025 — https://maze.co/resources/user-research-report-2025/
13. Maze, Future of User Research 2026 — https://maze.co/blog/future-user-research-2026/
14. Fortune Business Insights, UX research software market — https://www.fortunebusinessinsights.com/user-experience-ux-research-software-market-110632
15. User Interviews, Research incentives report — https://www.userinterviews.com/blog/research-incentives-report
16. VentureBeat, Listen Labs raises $69M — https://venturebeat.com/technology/listen-labs-raises-usd69m-after-viral-billboard-hiring-stunt-to-scale-ai
17. Research Live, Outset raises $80m — https://www.research-live.com/article/news/outset-raises-80m-in-funding/id/5155496
18. dscout, 300+ UXRs on research timelines — https://dscout.com/people-nerds/research-timelines
19. Tech.eu, Conveo raises $5.3M seed — https://tech.eu/2025/03/06/y-combinator-backed-conveo-raises-53m-seed-to-develop-ai-powered-research-coworker/
20. Built In, Strella raises $14M Series A — https://builtin.com/articles/strella-raises-14-million-series-a-for-ai-powered-customer-research-platform-20251017
21. TechCrunch, Sprig raises $30M — https://techcrunch.com/2022/08/02/sprig-raises-30m-to-help-companies-gauge-users-reactions-to-products
22. PLOS ONE / PMC, Monetary incentives meta-analysis (unverified, blocked) — https://pmc.ncbi.nlm.nih.gov/articles/PMC9844858
23. Singer et al. 1999, Incentives in interviewer-mediated surveys (unverified, unreadable PDF) — https://www.scb.se/contentassets/ca21efb41fee47d293bbee5bf7be7fb3/the-effect-of-incentives-on-response-rates-in-interviewer-mediated-surveys.pdf
24. NYU IFP summary of Pickard & Roster 2020 — https://ifp.nyu.edu/?p=1447762
25. arXiv 2610.23149, Can AI interview? — https://arxiv.org/abs/2610.23149
26. arXiv 2410.01824, AI Conversational Interviewing — https://arxiv.org/html/2410.01824v1
27. User Interviews, State of User Research 2025 — https://www.userinterviews.com/state-of-user-research-2025-report
28. User Interviews, Save money on recruiting — https://www.userinterviews.com/blog/how-to-save-money-on-user-research-recruiting
29. SEC, UserTesting 10-Q Q3 2022 — https://www.sec.gov/Archives/edgar/data/1557127/000155712722000055/user-20220930.htm
30. Thoma Bravo, UserTesting acquisition — https://www.thomabravo.com/press-releases/usertesting-to-be-acquired-by-thoma-bravo-and-sunstone-partners-for-1.3bn
31. Maze pricing — https://maze.co/pricing/
