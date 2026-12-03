import { notFound } from "next/navigation";
import { PublicPage } from "@/components/public-page";
import { PublishedList } from "@/components/published-list";
import { rooms } from "@/lib/rooms";
import Link from "next/link";
import { toolRegistry } from "@/lib/unit-converter";
import { linePilotEnabled } from "@/lib/line-policy";
import { LinePilot } from "@/components/line-pilot";
import { ServicesPilot } from "@/components/services-orders";
import { servicesPilotEnabled } from "@/lib/services-policy";
import { ShopCatalog } from "@/components/shop-catalog";

export const dynamic="force-dynamic";
export default async function RoomPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<Record<string,unknown>>}) {
  const {slug}=await params;
  const room=rooms.find(item=>item.slug===slug);
  if (!room) notFound();
  if (slug==="line") {
    return <PublicPage page="room" roomName={room.name} section={linePilotEnabled()?<LinePilot/>:<p>Madevi Line masih tertutup.</p>}/>;
  }
  if (slug==="shop") {
    return <PublicPage page="room" roomName={room.name} section={<ShopCatalog params={await searchParams}/>}/>;
  }
  return <PublicPage page="room" roomName={room.name} section={<>
    {slug==="services" && (servicesPilotEnabled() ? <ServicesPilot/> : <p>Pemesanan Madevi Services masih tertutup.</p>)}
    {slug==="tools"&&<ul className="my-4">{toolRegistry.map(tool=><li key={tool.id}>
      <Link className="underline" href={`/ruang/tools/${tool.id}`}>{tool.title}</Link>
    </li>)}</ul>}
    <PublishedList path={`/ruang/${slug}`} space={slug} params={await searchParams}/>
  </>}/>;
}
