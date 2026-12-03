import { PublicPage } from "@/components/public-page";
import { UnitConverter } from "@/components/unit-converter";
import { lengthConverter } from "@/lib/unit-converter";

export default function ConverterPage() {
  return <PublicPage page="content" contentTitle={lengthConverter.title} section={<UnitConverter/>}/>;
}
