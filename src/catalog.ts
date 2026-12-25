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
