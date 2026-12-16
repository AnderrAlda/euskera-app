// En web no hay widgets (P65): el mismo contrato que Bidea.ios.tsx y Bidea.android.tsx, sin hacer nada.
import type { WidgetProps } from "./snapshot";

const Bidea = {
  updateSnapshot(_props: WidgetProps): void {},
  updateTimeline(_entries: { date: Date; props: WidgetProps }[]): void {},
};

export default Bidea;
