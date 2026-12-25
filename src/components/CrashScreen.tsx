import { Component, type ReactNode } from "react";
import { logProblem } from "../lib/crashLog";
import ReportForm from "./ReportForm";

/** If a screen breaks, the shopkeeper gets a way back instead of a blank page. */
export default class CrashScreen extends Component<{ children: ReactNode }, { broken: boolean; report: boolean }> {
  state = { broken: false, report: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: unknown) {
    logProblem("screen", error);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="app">
        <div className="crash stack" role="alert">
          <h1>Something went wrong</h1>
          <p>Your saved bills are still on this phone. Restart Opeska to carry on.</p>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>Restart Opeska</button>
          {this.state.report ? (
            <ReportForm />
          ) : (
            <button type="button" className="btn block" onClick={() => this.setState({ report: true })}>Report this problem</button>
          )}
        </div>
      </div>
    );
  }
}
