import {notFound} from "next/navigation";
import {designPreviewEnabled} from "../../../lib/design-preview";
import PanelStart from "../../../components/panel-start";
export default function PanelDesignStart(){if(!designPreviewEnabled())notFound();return <PanelStart/>;}
