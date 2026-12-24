import { useApi } from "./useApi";
import { API } from "../lib/api";
import { isPrivateIp, parseIp } from "../lib/ip";

/**
 * One address looked up, with the ways that can go told apart: "never seen"
 * is an answer, and not the same one as "not an address" or "try again".
 *
 * Mount the caller with key={text}: a new address is a new lookup, and the
 * previous one's answer must not show for a frame under it.
 *
 * @returns {{ ip: string|null, profile: object|null, error: string,
 *   state: "invalid"|"loading"|"ready"|"unseen"|"private"|"error" }}
 */
export function useIpProfile(text) {
  const ip = parseIp(text);
  const { raw, error, status } = useApi(ip ? `${API.IPS}/${encodeURIComponent(ip)}` : null);

  let state;
  if (!ip || status === 400) state = "invalid";
  // Once there is a profile, the two-minute refresh failing does not take it away.
  else if (raw) state = "ready";
  else if (status === 404) state = isPrivateIp(ip) ? "private" : "unseen";
  else state = error ? "error" : "loading";

  return { ip, state, profile: state === "ready" ? raw : null, error };
}

/** What to say when there is no profile to show: a headline and a line under it. */
export function noProfileMessage(state, ip) {
  if (state === "invalid") {
    return {
      title: "That is not an IP address.",
      text: "It should look like 203.0.113.7 or 2001:db8::1. A name such as example.com is not looked up.",
    };
  }
  if (state === "private") {
    return {
      title: `${ip} is a private address.`,
      text: "It is only used inside a local network, so the device behind it is on the same network as whatever logged it.",
    };
  }
  return {
    title: `${ip} has never connected to this honeypot.`,
    text: "That is one server's view since November 2025. It does not mean the address is harmless.",
  };
}
