import { Component } from "react";
import Button from "../ui/Button";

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
