const CONTROLS: readonly [keys: string[], action: string][] = [
  [['W', '↑'], 'Accelerate'],
  [['S', '↓'], 'Brake / reverse'],
  [['A', 'D', '←', '→'], 'Steer'],
  [['Space'], 'Handbrake (drift)'],
  [['R'], 'Recover car'],
  [['Esc'], 'Pause / resume'],
];

export function ControlsList() {
  return (
    <dl className="controls-list">
      {CONTROLS.map(([keys, action]) => (
        <div key={action}>
          <dt>
            {keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}
          </dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}
