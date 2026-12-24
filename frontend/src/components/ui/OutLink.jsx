/** A link that leaves the site, in a tab of its own. */
const OutLink = ({ href, plain = false, className = "", children, ...rest }) => (
  <a href={href} target="_blank" rel="noreferrer" className={`${plain ? "" : "link"} ${className}`} {...rest}>
    {children}
  </a>
);

export default OutLink;
