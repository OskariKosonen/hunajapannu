import { memo, useState } from "react";
import YearChart from "./YearChart";
import PageLink from "../ui/PageLink";
import Readout from "../ui/Readout";
import { ErrorNotice } from "../ui/states";
import { useApi } from "../../hooks/useApi";
import { useNearView } from "../../hooks/useNearView";
import { API } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { formatDay, formatFullDay, incidentOn } from "../../lib/history";
import { INCIDENTS } from "../../lib/incidents";
import { incidentAnchor } from "../../lib/siteSearch";

/**
 * The year chart as the front page shows it: the shape of every day so far,
 * the numbers over the days something broke, and one line about the day
 * pointed at. The full version, with its figures and ranges, is on How it
 * runs.
 */
const YearFigure = ({ height = 290 }) => {
  const [ref, near] = useNearView();
  const api = useApi(near ? API.HISTORY : null);
  const [selected, setSelected] = useState("");
  const [hovered, setHovered] = useState(null);
  const days = api.raw?.days ?? [];
  const day = days.find((d) => d.day === (hovered ?? selected));
  const incident = day ? incidentOn(INCIDENTS, day.day) : null;

  if (api.error && !api.raw) {
    return (
      <div ref={ref}>
        <ErrorNotice onRetry={api.refetch}>Could not load the days: {api.error}</ErrorNotice>
      </div>
    );
  }
  return (
    <div ref={ref}>
      <div className="bleed">
        <YearChart
          days={days}
          today={api.raw?.to}
          incidents={INCIDENTS}
          selected={selected}
          onSelect={setSelected}
          onHover={setHovered}
          height={height}
        />
      </div>
      <Readout>
        {day ? (
          <>
            <strong>{formatFullDay(day.day)}</strong>
            {day.state === "counted"
              ? `${formatNumber(day.events)} events from ${formatNumber(day.uniqueIps)} addresses.`
              : day.state === "empty"
                ? "No events are stored."
                : "Not counted yet."}{" "}
            {incident && (
              <PageLink to="running" hash={incidentAnchor(incident)}>
                {incident.number}: {incident.title}
              </PageLink>
            )}
          </>
        ) : days.length > 0 ? (
          `Events per day since ${formatDay(api.raw.from)}. The numbers mark what broke.`
        ) : null}
      </Readout>
    </div>
  );
};

export default memo(YearFigure);
