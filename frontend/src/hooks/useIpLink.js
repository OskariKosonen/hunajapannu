import { createContext, useContext } from "react";

/**
 * How an address anywhere on the page opens its profile. The shell provides
 * the function; an IpLink reads it, so no panel has to pass it down. Outside
 * a provider the link is an ordinary one and loads the page it points at.
 */
export const OpenIpContext = createContext(null);

export const useOpenIp = () => useContext(OpenIpContext);
