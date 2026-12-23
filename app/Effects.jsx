import { newStamp } from './stamp';

export function Slider({ id, label, value, disabled, onChange }) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" value={value} disabled={disabled} aria-valuetext={`${value}%`}
        onChange={event => onChange(event.target.valueAsNumber)} />
      <output htmlFor={id}>{value}%</output>
    </>
  );
}

const lighting = { flash: 'Flash', leak: 'Light leak', bloom: 'Bloom', vignette: 'Vignette' };

export default function Effects({ effects, adjust, disabled, stamp, updateStamp }) {
  return (
    <div className="effects">
      <div className="sliders">
        {Object.entries(lighting).map(([key, label]) =>
          <Slider key={key} id={key} label={label} value={effects[key]} disabled={disabled}
            onChange={value => adjust(key, value)} />)}
      </div>
      <label className="stamp-switch">
        <input type="checkbox" checked={!!stamp} onChange={event => updateStamp(event.target.checked ? newStamp() : null)} />
        Date stamp
      </label>
      {stamp && <div className="stamp-fields">
        <label>Date
          <input type="date" required min="0001-01-01" max="9999-12-31" value={stamp.date}
            onChange={event => updateStamp({ ...stamp, date: event.target.validity.valid ? event.target.value : '' })} />
        </label>
        <label>Color
          <input type="color" value={stamp.color} onChange={event => updateStamp({ ...stamp, color: event.target.value })} />
        </label>
        <label>Position
          <select value={stamp.position} onChange={event => updateStamp({ ...stamp, position: event.target.value })}>
            <option value="bottom-right">Bottom right</option>
            <option value="bottom-left">Bottom left</option>
            <option value="top-right">Top right</option>
            <option value="top-left">Top left</option>
          </select>
        </label>
      </div>}
    </div>
  );
}
