import { PLACES } from '../lib/places.ts';

const colorOf = (line: string) => PLACES.find((p) => p.line === line)!.color;
const CARS = ['Hudson Line', 'Harlem Line', 'New Haven Line'].map(colorOf);
const CAR = 104;
/** Left edge of the last car, so the train sits in the middle of the 1200-wide drawing. */
const START = 600 - (CARS.length * CAR) / 2;
const WINDOWS = [10, 32, 54, 76];

const tiles = (count: number, width: number, draw: (key: number) => React.ReactNode) =>
  Array.from({ length: count }, (_, i) => <g key={i} transform={`translate(${i * width})`}>{draw(i)}</g>);

const Tree = ({ x, tall = 0 }: { x: number; tall?: number }) => <path d={`M${x} 128v-${14 + tall}h-11l13-${26 + tall / 2} 13 ${26 + tall / 2}h-11v${14 + tall}z`} />;

/** Both sit at the bottom of a window, centered on x. */
const Person = ({ x }: { x: number }) => <path className="loader-ink" transform={`translate(${x} 100)`} d="M-5.5 0a5.5 4.5 0 0 1 11 0zM-3-7.5a3 3 0 0 1 6 0a3 3 0 0 1-6 0z" />;
const Cat = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 100)`}>
    <path className="loader-ink" d="M-5.5 0v-11.5l3.5 3h4l3.5-3v11.5z" />
    <path fill="#ffd84d" d="M-3.5-6h2v2h-2zM1.5-6h2v2h-2z" />
  </g>
);

/** A train rolling through the countryside. Screen readers get the words, unless the page has already announced them. */
export function TrainLoader({ announced = false }: { announced?: boolean }) {
  return (
    <div className="loader">
      <span className="loader-text" aria-hidden={announced || undefined}>Loading trains</span>
      <svg viewBox="0 0 1200 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <g className="loader-hills">
          {tiles(4, 400, () => <path d="M0 128V90C45 60 100 50 160 76S220 84 270 66S355 120 400 90V128z" />)}
        </g>
        <g className="loader-near">
          {tiles(3, 600, () => (
            <>
              <Tree x={40} /><Tree x={66} tall={10} />
              <path d="M150 128V98l22-18 22 18v30h-16v-14h-12v14z" />
              <Tree x={226} />
              {/* Tarrytown's lighthouse */}
              <path d="M330 128l4-50h-3v-5h4V62l9-7 9 7v11h4v5h-3l4 50z" />
              <Tree x={430} tall={6} /><Tree x={458} /><Tree x={484} tall={14} />
              <path d="M556 128V52h-12v-4h12v-6h4v6h12v4h-12v76z" />
            </>
          ))}
        </g>
        <path className="loader-rail" d="M0 129H1200" />
        <g className="loader-ties">{tiles(27, 48, () => <path d="M0 131h22v5H0z" />)}</g>
        {CARS.map((color, i) => {
          const front = i === CARS.length - 1;
          return (
            <g key={color} transform={`translate(${START + i * CAR})`}>
              <g className="loader-car" style={{ animationDelay: `${i * -0.17}s` }}>
                {!front && <path className="loader-ink" d="M98 112h10v5H98z" />}
                <path fill={color} d={front ? 'M0 78H76Q98 82 103 108V120H0z' : 'M0 78H99V120H0z'} />
                {WINDOWS.slice(0, front ? 3 : 4).map((x) => <path key={x} fill="#fff" d={`M${x} 86h15v14h-15z`} />)}
                {front && <path fill="#fff" d="M78 86Q90 90 94 100H78z" />}
                {/* A few passengers, one of them a cat */}
                {i === 0 && <Person x={39.5} />}
                {i === 1 && <Cat x={61.5} />}
                {front && <Person x={17.5} />}
                <path fill="#fff" fillOpacity="0.55" d={front ? 'M0 106h102l1 3H0z' : 'M0 106h99v3H0z'} />
              </g>
              {[18, 34, 68, 84].map((x) => (
                <g key={x} transform={`translate(${x} 122)`}>
                  <g className="loader-wheel"><circle r="6.5" /><path d="M-4.5 0h9M0-4.5v9" /></g>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
