import { Component } from "react";
import Button from "../ui/Button";
import { isLoadError } from "../../lib/lazyView";

/**
 * Keeps one misbehaving part from taking the page down with it.
 *
 * Every part renders data straight from the API, so a single unexpected
 * shape — a null where a number was assumed, say — would otherwise throw
 * during render and leave the whole site blank. Contained here, the
 * rest of the page carries on and the broken part says so.
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(`"${this.props.name}" crashed:`, error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    // React remembers a download that failed and fails again with it, so the
    // only way to try again is to load the page.
    if (isLoadError(this.state.error)) {
      return (
        <section role="alert" className="mt-10 max-w-[40em]">
          <p className="text-xl font-medium text-danger">
            {this.props.name ? `This part did not load: ${this.props.name}.` : "This part of the page did not load."}
          </p>
          <p className="mt-2 text-fg-muted">The connection may have dropped for a moment.</p>
          <Button className="mt-5" onClick={() => window.location.reload()}>
            Load the page again
          </Button>
        </section>
      );
    }

    return (
      <section role="alert" className="mt-10 max-w-[40em]">
        <p className="text-xl font-medium text-danger">
          {this.props.name ? `Could not show this part: ${this.props.name}.` : "Could not show this part of the page."}
        </p>
        <p className="mt-2 text-fg-muted">
          The mistake is in the page, not in the data, and the rest of the page still works. Details are in the browser console.
        </p>
        <Button className="mt-5" onClick={() => this.setState({ error: null })}>
          Try again
        </Button>
      </section>
    );
  }
}

export default ErrorBoundary;
