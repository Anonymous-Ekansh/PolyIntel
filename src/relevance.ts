import { type News, type Series } from "./model";
import { bond, type Position } from "./analysis";

// Editorial research channels, kept independent of observed returns. These
// surface questions to check; they are not empirical estimates of sensitivity.
export function relevance(event: News, positions: Position[]) {
  let focus: Series = "BC_2YEAR";
  let channel = "US policy rates";
  let sector = "Banks and other lenders";
  let question =
    "Compare the short end of the curve with longer maturities before drawing conclusions about funding costs.";
  let matches = (p: Position) => bond(p.factor);
  if(event.type==="India"){
    focus=event.id==="india-repo"?"BANK":"NIFTY50"
    sector=focus==="BANK"?"Indian banks":"Indian listed companies"
    channel="Indian equity funds"
    question="Compare the Nifty Bank and Nifty 50 fund NAVs. The broad fund also holds banks, so these observations overlap."
    matches=p=>["BANK","NIFTY50","NEXT50"].includes(p.factor)
  }else if(event.type==="Crypto"){
    focus=event.id.startsWith("btc")?"BTC":"ETH"
    channel=focus==="BTC"?"Bitcoin":"Ethereum"
    sector=focus==="BTC"?"Bitcoin infrastructure":"Ethereum infrastructure"
    question="Compare the two USD reference changes. Network events can be anticipated and several developments can fall in a UTC day."
    matches=p=>p.factor===focus
  }else if (event.type === "Inflation") {
    focus = "BC_10YEAR";
    channel = "Nominal and real rates";
    sector = "Fixed income and rate-sensitive borrowers";
    question =
      "Check whether nominal yields and real yields moved together. The difference can reflect inflation compensation and risk premia.";
  } else if (
    event.publisher === "Bank of Japan" ||
    event.publisher === "HM Treasury"
  ) {
    const ccy = event.publisher === "Bank of Japan" ? "JPY" : "GBP";
    focus = ccy;
    channel = ccy + " currency exposure";
    sector = ccy === "JPY" ? "Japanese exporters" : "UK importers";
    question =
      "Check unhedged currency exposure. A euro cross also reflects changes in the euro.";
    matches = (p) => p.factor === ccy;
  } else if (event.type === "Geopolitics") {
    channel = "Euro currency exposure";
    focus = "USD";
    sector = "European energy importers";
    question =
      "Compare euro-denominated cash exposure with the currency of energy purchases. The desk does not price oil contracts.";
    matches = (p) => p.factor === "EUR";
  } else if (event.type === "Banking") {
    sector = "Depository institutions";
    channel = "Bank funding and rates";
    question =
      "Use Treasury yields for rate context. Bank credit spreads and bank equity returns are outside the model.";
  } else if (event.type === "Policy news") {
    channel = "Policy context";
    question =
      "Check the release for new policy information. Minutes and schedule notices do not necessarily change rates.";
  }
  const linked = positions.filter(matches);
  return {
    focus,
    channel,
    sector,
    question,
    linkedUSD: linked.reduce((n, p) => n + p.usd, 0),
    factors: [...new Set(linked.map((p) => p.factor))],
  };
}
