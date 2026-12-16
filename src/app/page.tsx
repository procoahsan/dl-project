import SiteNav from "@/components/SiteNav";
import Finding from "@/sections/Finding";
import Cases from "@/sections/Cases";
import Architecture from "@/sections/Architecture";
import Protocol from "@/sections/Protocol";
import Results from "@/sections/Results";
import Explainability from "@/sections/Explainability";
import Conclusion from "@/sections/Conclusion";

export const dynamic = "force-static";

export default function Page() {
  return (
    <>
      <a href="#finding" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-ink focus:px-3 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <SiteNav />
      <main>
        <Finding />
        <Cases />
        <Architecture />
        <Protocol />
        <Results />
        <Explainability />
        <Conclusion />
      </main>
    </>
  );
}
