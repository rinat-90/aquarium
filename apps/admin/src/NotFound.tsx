import { Link } from 'react-router';

export function NotFound() {
  return (
    <div className="page-head">
      <h1>Nothing here</h1>
      <p>
        This page doesn&apos;t exist, or what it showed was deleted.{' '}
        <Link to="/families">See all families</Link>
      </p>
    </div>
  );
}
