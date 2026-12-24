/**
 * Names of networks, readable.
 *
 * The registry's names are whatever was typed into a form years ago. The few
 * that everybody knows under another name get it; the rest stay as they are,
 * because guessing at capitals in a company's name gets it wrong.
 */
const KNOWN = {
  "DIGITALOCEAN-ASN": "DigitalOcean",
  "GOOGLE-CLOUD-PLATFORM": "Google Cloud",
  GOOGLE: "Google",
  "AMAZON-AES": "Amazon",
  "AMAZON-02": "Amazon",
  "MICROSOFT-CORP-MSN-AS-BLOCK": "Microsoft",
  "ORACLE-BMC-31898": "Oracle Cloud",
  "UCLOUD INFORMATION TECHNOLOGY HK LIMITED": "UCloud Hong Kong",
  UUNET: "Verizon (UUNET)",
  "AKAMAI-LINODE-AP": "Akamai (Linode)",
  "HURRICANE": "Hurricane Electric",
};

/** "DIGITALOCEAN-ASN" -> "DigitalOcean". Null stays null. */
export const networkName = (org) => (org ? (KNOWN[org] ?? org) : null);

const LEGAL =
  /[\s,]+(?:Co\.?,?\s*Ltd\.?|Pte\.?\s*Ltd\.?|Sdn\.?\s*Bhd\.?|International\s+Ltd|Srv\s+Limited|S\.?r\.?l\.?|S\.A\.|B\.V\.|GmbH|LLC|Ltd\.?|Limited|LTDA|INC\.?|Inc\.?|UG|AS|SAS|JSC)$/;

/** Without the legal form, for a label with little room. */
export const shortNetworkName = (org) => networkName(org)?.replace(LEGAL, "") ?? null;
