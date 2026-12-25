import { loadDesk } from "../src/read";
import Desk from "../components/Desk";
import {redirect} from "next/navigation"

export const dynamic = "force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
 const params=await searchParams
 if(!params.view&&!params.event)redirect("/investigate")
 return <Desk data={loadDesk()} />;
}
