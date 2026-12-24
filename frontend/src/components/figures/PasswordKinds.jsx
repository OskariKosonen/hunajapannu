import { memo } from "react";
import Clause from "../ui/Clause";
import { PASSWORD_KINDS } from "../../lib/passwords";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * Every login attempt by what its password was made of: the whole as one bar,
 * cut in proportion, with its name and share under each piece. It is the key to
 * the pairs above it as well, so pressing a piece lights those of its kind.
 *
 * <PasswordKinds anatomy={api.raw} active="same" />
 *
 * @param {object|null} anatomy  /creds/anatomy. The kinds do not overlap.
 * @param {string} [active]      The kind in honey, or "" while something else is.
 */
const PasswordKinds = ({ anatomy, active }) => {
  const attempts = Number(anatomy?.attempts) || 0;
  const kinds = PASSWORD_KINDS.map((k) => ({ ...k, count: Number(anatomy?.kinds?.[k.id]) || 0 })).filter((k) => k.count > 0);
  if (!attempts || kinds.length === 0) return <div className="min-h-[21.5rem] md:min-h-[7.75rem]" />;
  return (
    <ul
      aria-label="Login attempts by what the password was made of"
      className="min-h-[21.5rem] md:grid md:min-h-[7.75rem] md:grid-cols-[var(--kinds)] md:gap-x-0.5"
      style={{ "--kinds": kinds.map((k) => `minmax(9.5rem, ${k.count}fr)`).join(" ") }}
    >
      {kinds.map((k) => {
        const lit = k.id === active;
        const share = (k.count / attempts) * 100;
        return (
          <li key={k.id} className="border-t border-line first:border-t-0 md:border-t-0">
            <Clause
              // Whatever else was being followed gives way to it.
              set={{ kind: k.id, pick: null }}
              active={lit}
              plain
              title={`${formatNumber(k.count)} of ${formatNumber(attempts)} attempts`}
              className="group block py-3 md:py-0"
            >
              <span
                aria-hidden="true"
                style={{ "--share": `${share}%` }}
                className={cx("hidden h-2.5 transition-colors duration-100 md:block", lit ? "bg-honey" : "bg-data group-hover:bg-accent")}
              />
              <span className="flex items-baseline justify-between gap-4 md:mt-2.5 md:flex-col md:items-start md:gap-0">
                <span>
                  <span className="block">{k.label}</span>
                  <span className="mono block text-sm text-fg-subtle">{k.example}</span>
                </span>
                <span className={cx("text-2xl font-medium tabular-nums md:order-first", !lit && "text-fg-muted")}>{Math.round(share)}%</span>
              </span>
              <span
                aria-hidden="true"
                style={{ width: `${share}%` }}
                className={cx("mt-2 block h-[3px] min-w-[3px] md:hidden", lit ? "bg-honey" : "bg-data")}
              />
            </Clause>
          </li>
        );
      })}
    </ul>
  );
};

export default memo(PasswordKinds);
