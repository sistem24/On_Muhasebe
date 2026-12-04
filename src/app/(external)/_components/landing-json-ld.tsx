import { JsonLd } from "@/lib/seo/json-ld";
import { faqPageSchema, itemListSchema, softwareApplicationSchema } from "@/lib/seo/structured-data";

import { AVAILABLE_MODULES, FAQ_ITEMS, FEATURES } from "./landing-content";

/** Landing'e özgü yapılandırılmış veri. Organization ve WebSite, `(external)/layout.tsx` içinde eklenir. */
export function LandingJsonLd() {
  return (
    <JsonLd
      data={[
        softwareApplicationSchema(FEATURES.map((feature) => feature.title)),
        faqPageSchema(FAQ_ITEMS),
        itemListSchema("Ön muhasebe modülleri", AVAILABLE_MODULES),
      ]}
    />
  );
}
