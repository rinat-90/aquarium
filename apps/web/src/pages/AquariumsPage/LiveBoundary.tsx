import { Component, type ReactNode } from 'react';
import { reportError } from '../../lib/report-error';

type Props = { children: ReactNode; onFail: () => void };

/** The still picture stays when the live aquarium cannot start. */
export class LiveBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportError(error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
