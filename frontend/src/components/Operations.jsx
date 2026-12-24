import OutLink from "./ui/OutLink";
import { proseParts } from "../lib/incidents";
import { GITHUB } from "../lib/site";

/**
 * How a change reaches production, how a fault reaches the owner, and what
 * limits the damage of either. Every line is from the README, the workflows or
 * ops/, which say the same thing at more length: change one, change both.
 */

const GROUPS = [
  {
    title: "Getting a change out",
    items: [
      [
        "Tested against a real database",
        "A push to main runs 287 integration checks against PostgreSQL 16 on GitHub's machines. Nothing is deployed until they pass.",
      ],
      [
        "Each migration runs once",
        "They are checksummed. One that fails, or was edited after it ran, stops the deploy and the version already running stays.",
      ],
      ["Rolled back by itself", "If the API is not healthy within two minutes of a deploy, the previous version is put back."],
    ],
  },
  {
    title: "Noticing trouble",
    items: [
      [
        "Watched for silence",
        "The likely failure is everything running and no data arriving, so the health check reports the age of the newest event.",
      ],
      [
        "Checked from outside",
        "GitHub asks every 30 minutes and opens an issue when events stop, the database is down, the disk runs low or the clocks disagree. It reminds once a day and closes the issue after recovery.",
      ],
      [
        "The Pi reports on itself",
        "Its temperature, load, memory, disk and undelivered events come from a thread that keeps running while delivery is stuck.",
      ],
    ],
  },
  {
    title: "Limiting the damage",
    items: [
      [
        "Copied every night",
        "The database is dumped to the Raspberry Pi. A copy replaces the oldest one only after its checksum matches.",
      ],
      [
        "A forwarder with few rights",
        "It runs as its own user with `NoNewPrivileges`, `ProtectSystem=strict` and `PrivateTmp`, and can write to one directory.",
      ],
      [
        "Closed to strangers' code",
        "Deploys run on the server itself, so no workflow starts from a pull request. A fork cannot reach it.",
      ],
    ],
  },
];

const Text = ({ children }) =>
  proseParts(children).map((part, i) =>
    part.code ? (
      <code key={i} className="mono text-fg">
        {part.text}
      </code>
    ) : (
      part.text
    )
  );

const Operations = () => (
  <>
    <div className="mt-[clamp(32px,3.6vw,52px)] grid gap-x-[clamp(32px,5vw,80px)] gap-y-12 nav:grid-cols-3">
      {GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="border-b border-line-strong pb-2.5 text-xl font-medium tracking-[-0.018em]">{g.title}</h3>
          <dl className="grid gap-x-10 md:grid-cols-3 nav:block">
            {g.items.map(([name, text]) => (
              <div key={name} className="pt-5">
                <dt className="font-medium">{name}</dt>
                <dd className="mt-0.5 text-sm text-fg-muted">
                  <Text>{text}</Text>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
    <p className="mt-9 text-fg-muted">
      All of it is in the repository: <OutLink href={GITHUB}>the source</OutLink>,{" "}
      <OutLink href={`${GITHUB}/tree/main/.github/workflows`}>the workflows</OutLink> and{" "}
      <OutLink href={`${GITHUB}/tree/main/ops`}>the server&apos;s configuration</OutLink>.
    </p>
  </>
);

export default Operations;
