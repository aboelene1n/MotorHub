import { useRouteError } from 'react-router-dom';
export default function RouteError() {
  useRouteError();
  return (
    <main className="container workspace">
      <span className="eyebrow red">A BUMP IN THE ROAD</span>
      <h1>Something went wrong.</h1>
      <p>Please reload the page or return to MotorHub.</p>
      <div className="row-actions">
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload page
        </button>
        <a className="btn btn-secondary" href="/">
          Return home
        </a>
      </div>
    </main>
  );
}
