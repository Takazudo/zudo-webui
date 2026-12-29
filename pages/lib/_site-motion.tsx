"use client";
import { getScope, type Ref } from "@takazudo/zfb/zudo-react";
import { installMotion } from "../../ui/motion";

export default function SiteMotion() {
  const status: Ref<HTMLDivElement> = { current: null };
  getScope().onActivate(() => installMotion({ indicator: status.current! }));
  return (
    <div ref={status} class="zui-route-status" role="status" hidden>
      ページを読み込んでいます…
    </div>
  );
}
