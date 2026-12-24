import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { movedBy, replaceParams, savedPosition, scrollWhenReady, trackEntries } from "../lib/nav";
import { filterAnchor, pageById, resolveView } from "../lib/pages";

/**
 * Which page the address asks for. Read when the address changes by a
 * navigation, and not when a filter rewrites it in place.
 *
 * `key` is the identity of what is on screen: a page, or one attacker. While
 * it stays the same the page stays mounted, so moving between two parts of a
 * page keeps everything the reader had open.
 *
 * `lost` is a path the site does not have. The server answers every path with
 * the same page, so telling is up to this one.
 *
 * @returns {{ page: object, ip: string, session: string, lost: boolean, key: string, hash: string }}
 */
function readRoute() {
  const lost = !["/", "/index.html"].includes(window.location.pathname);
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("view");
  const { view, anchor, params: extra } = resolveView(raw);
  // An old name in the address bar becomes the present one, so that what gets
  // copied from it is the link that will last.
  if (!lost && raw && (raw !== view || view === "overview")) {
    replaceParams({ view: view === "overview" ? null : view, ...extra }, anchor ?? undefined);
  }
  const ip = params.get("ip") ?? "";
  const session = params.get("session") ?? "";
  return {
    page: pageById(view),
    ip,
    session,
    lost,
    // A visit without its address is looked up by the page itself, and picking
    // another of the same attacker's visits is not another page.
    key: lost ? "lost" : ip ? `attacker:${ip}` : session ? "visit" : view,
    hash: window.location.hash.slice(1) || (lost || ip || session ? "" : filterAnchor(view, params)),
  };
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute);

  useLayoutEffect(trackEntries, []);
  useEffect(() => {
    const onPop = () => setRoute(readRoute());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Where to stand on the new page. A link starts at its top or at the part it
  // names; Back, and a reload, return to where the reader was.
  // Before the browser paints: a frame at the wrong place reads as a jump.
  const first = useRef(true);
  useLayoutEffect(() => {
    const loading = first.current;
    first.current = false;
    const move = movedBy();
    if (move === "replace") return undefined;
    const saved = move === "push" ? null : savedPosition();
    if (saved != null) return scrollWhenReady(() => saved);
    if (route.hash) {
      return scrollWhenReady(() => {
        const el = document.getElementById(route.hash);
        if (!el) return null;
        const margin = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        return Math.round(el.getBoundingClientRect().top + window.scrollY - margin);
      });
    }
    if (!loading) window.scrollTo({ top: 0, behavior: "instant" });
    return undefined;
  }, [route]);

  return route;
}
