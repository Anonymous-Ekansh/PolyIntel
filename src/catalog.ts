import type { News } from "./model";

// Each row records the original embargo time (UTC) and unadjusted 12-month CPI-U change.
const releases = [
  ["2022-07-13", "12:30", "June", "9.1"],
  ["2022-08-10", "12:30", "July", "8.5"],
  ["2022-09-13", "12:30", "August", "8.3"],
  ["2022-10-13", "12:30", "September", "8.2"],
  ["2022-11-10", "13:30", "October", "7.7"],
  ["2022-12-13", "13:30", "November", "7.1"],
  ["2023-01-12", "13:30", "December", "6.5"],
];
export const initialEvent = "cpi-2022-11-10";
export const curated: News[] = [
  {id:"india-count",type:"India",date:"2024-06-03",time:"2024-06-04T02:30:00Z",publisher:"Election Commission of India",
   title:"India’s general election count scheduled to begin",
   summary:"Counting was scheduled for 08:00 IST on 4 June. This marks the scheduled start, not the time of the results or the earlier notice.",
   url:"https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2022466&lang=2&reg=48"},
  {id:"india-budget",type:"India",date:"2025-02-01",time:"2025-02-01T07:58:00Z",publisher:"India Ministry of Finance",
   title:"Union Budget outlines new income tax slabs",
   summary:"The ministry published its summary of new tax slabs at 13:28 IST. This is the press release time, which may follow the speech.",
   url:"https://www.pib.gov.in/PressReleasePage.aspx?PRID=2098406&lang=2&reg=3"},
  {id:"india-repo",type:"India",date:"2025-06-06",time:"2025-06-06T11:18:00Z",publisher:"Press Information Bureau",
   title:"India reports a 50 bp RBI repo rate cut",
   summary:"The 16:48 IST government summary reported a cut to 5.50%. The decision had already been announced. This timestamp applies to the summary only.",
   url:"https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=154573&lang=2&reg=3"},
  {id:"btc-halving",type:"Crypto",date:"2024-04-19",time:"2024-04-20T00:09:27Z",publisher:"Blockchain.com Explorer",
   title:"Bitcoin halving at block 840,000",summary:"The block timestamp marks the subsidy change from 6.25 to 3.125 BTC. A block timestamp approximates network observation time.",
   url:"https://www.blockchain.com/explorer/blocks/btc/840000"},
  {id:"btc-etp",type:"Crypto",date:"2024-01-10",time:null,publisher:"US SEC",title:"SEC approves listing of spot Bitcoin ETPs",summary:"The Commission approved listing and trading of several spot bitcoin exchange-traded products. The release clock is unverified.",
   url:"https://www.sec.gov/newsroom/speeches-statements/gensler-statement-spot-bitcoin-011023"},
  {id:"eth-merge",type:"Crypto",date:"2022-09-15",time:"2022-09-15T06:42:42Z",publisher:"Ethereum.org",title:"Ethereum switches to proof of stake",
   summary:"Ethereum’s Paris upgrade marks the change in consensus. Timing is taken from the network history.",
   url:"https://ethereum.org/ethereum-forks/"},
  {id:"eth-dencun",type:"Crypto",date:"2024-03-13",time:"2024-03-13T13:55:00Z",publisher:"Ethereum Foundation",title:"Ethereum Dencun scheduled activation",
   summary:"The Foundation scheduled mainnet activation for epoch 269568. The clock marks the scheduled upgrade, which was public in advance.",
   url:"https://blog.ethereum.org/2024/02/27/dencun-mainnet-announcement"},
  {id:"eth-pectra",type:"Crypto",date:"2025-05-07",time:"2025-05-07T10:05:11Z",publisher:"Ethereum Foundation",title:"Ethereum Pectra scheduled activation",
   summary:"The Foundation scheduled mainnet activation for epoch 364032. The clock marks the scheduled upgrade, which was public in advance.",
   url:"https://blog.ethereum.org/en/2025/04/23/pectra-mainnet"},
  {
    id: "eu-sanctions",
    date: "2022-06-03",
    time: null,
    title: "EU adopts sixth sanctions package on Russia",
    summary:
      "The Council announced a phased ban on imports of Russian oil, with exceptions for some pipeline supplies.",
    url: "https://www.consilium.europa.eu/en/press/press-releases/2022/06/03/russia-s-aggression-against-ukraine-eu-adopts-sixth-package-of-sanctions/",
    type: "Geopolitics",
    publisher: "Council of the EU",
  },
  ...releases.map(([date, time, month, value], i): News => ({
    id: "cpi-" + date,
    date,
    time: date + "T" + time + ":00Z",
    publisher: "Bureau of Labor Statistics",
    type: "Inflation",
    url:
      "https://www.bls.gov/news.release/archives/cpi_" +
      date.slice(5, 7) +
      date.slice(8) +
      date.slice(0, 4) +
      ".htm",
    title: "US inflation " + (i ? "eases to " : "reaches ") + value + "%",
    summary:
      date === "2022-11-10"
        ? "Seasonally adjusted CPI rose 0.4% in October. Annual inflation fell from 8.2% to 7.7%."
        : `US consumer prices rose ${value}% in the 12 months through ${month} 2022, before seasonal adjustment.`,
  })),
  {
    id: "uk-growth",
    title: "UK government announces Growth Plan",
    type: "Fiscal policy",
    date: "2022-09-23",
    time: null,
    publisher: "HM Treasury",
    summary:
      "The plan set out changes to UK taxation and energy support. The publication date alone cannot establish which FX sample came first.",
    url: "https://www.gov.uk/government/publications/the-growth-plan-2022-documents/the-growth-plan-2022-html",
  },
  {
    id: "btfp",
    title: "Fed announces bank funding program",
    type: "Banking",
    date: "2023-03-12",
    time: "2023-03-12T22:15:00Z",
    publisher: "Federal Reserve",
    summary:
      "The Bank Term Funding Program made additional funding available to eligible depository institutions.",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20230312a.htm",
  },
  {
    id: "boj-2024",
    title: "Japan ends negative interest rate policy",
    type: "Central banks",
    date: "2024-03-19",
    time: null,
    publisher: "Bank of Japan",
    summary:
      "The Bank of Japan changed its monetary policy framework, including its approach to yield curve control.",
    url: "https://www.boj.or.jp/en/mopo/mpmdeci/state_2024/k240319a.htm",
  },
  {
    id: "fed-2024",
    title: "Fed cuts rates by 50 basis points",
    type: "Central banks",
    date: "2024-09-18",
    time: "2024-09-18T18:00:00Z",
    publisher: "Federal Reserve",
    summary:
      "The FOMC lowered its target range for the federal funds rate to 4.75%–5.00%.",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a.htm",
  },
];
