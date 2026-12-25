import { loadDesk } from "../src/read";
import Desk from "../components/Desk";

export const dynamic = "force-dynamic";
export default function Page() {
  return <Desk data={loadDesk()} />;
}
