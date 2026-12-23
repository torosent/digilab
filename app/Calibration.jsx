import { useEffect, useRef, useState } from 'react';
import { accepted, decodePhoto, download } from './images';
import { createCanvas, filterOrder, filters, renderLook } from './filters';
import { calibrate } from './calibration';
import { cubeText } from './lut';

async function readFrame(file, match) {
  const { image } = await decodePhoto(file);
  try {
    const { width, height } = image;
    if (match && Math.abs(width * match.height / (height * match.width) - 1) > .005) {
      throw new Error('Aspect ratios differ. Turn off borders and cropping.');
    }
    const scale = Math.min(1, 384 / Math.max(width, height));
    const frame = createCanvas(match?.frame.width ?? Math.max(1, Math.round(width * scale)),
      match?.frame.height ?? Math.max(1, Math.round(height * scale)));
    const ctx = frame.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, frame.width, frame.height);
    return { frame, width, height, data: ctx.getImageData(0, 0, frame.width, frame.height).data };
  } finally {
    image.close();
  }
}

async function readPair(row, index) {
  const input = await readFrame(row.original);
  const target = await readFrame(row.target, input);
  const { width, height } = input.frame;
  const canvas = createCanvas(width, height);
  renderLook(input.frame, canvas, index);
  const base = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  return { width, height, original: input.data, target: target.data, base };
}

const metrics = { color: 'RGB color', brightness: 'Brightness', contrast: 'Contrast', edges: 'Border brightness', texture: 'Texture' };

function Proof({ data, width, height, label }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  }, [data, width, height]);
  return <figure><canvas ref={ref} width={width} height={height} aria-label={label} /><figcaption>{label}</figcaption></figure>;
}

function Pair({ title, id, remove }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <label>Original<input name={`original-${id}`} type="file" accept={accepted} required /></label>
      <label>Filtered export<input name={`target-${id}`} type="file" accept={accepted} required /></label>
      {remove && <button type="button" onClick={remove} aria-label={`Remove ${title}`}>Remove</button>}
    </fieldset>
  );
}

export default function Calibration({ initial, onApply }) {
  const [index, setIndex] = useState(initial || 6);
  const [rows, setRows] = useState([1]);
  const next = useRef(2);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = useRef(null);
  const name = filters[index][0];
  const clear = () => { setReport(null); setError(''); };

  async function measure(event) {
    event.preventDefault();
    const files = new FormData(event.currentTarget);
    clear();
    setBusy(true);
    let label = '';
    try {
      const training = [];
      let check;
      for (const id of [...rows, 'check']) {
        label = id === 'check' ? 'Check pair: ' : `Training pair ${training.length + 1}: `;
        const pair = await readPair({ original: files.get(`original-${id}`), target: files.get(`target-${id}`) }, index);
        if (id === 'check') check = pair;
        else training.push(pair);
      }
      label = '';
      setReport({ ...calibrate(training, check), check });
    } catch (err) {
      setError(label + (err.message || 'Could not read the pairs. Check your files and try again.'));
    } finally {
      setBusy(false);
      requestAnimationFrame(() => status.current?.focus());
    }
  }

  function saveCube() {
    download(new File([cubeText(report.lut, name)], `${name}-correction.cube`, { type: 'text/plain' }));
  }

  return (
    <main className="calibration">
      <h2>Calibrate a look</h2>
      <p>Choose the preset used for your reference exports. Train on one or more scenes, then check the result on a different scene. Your photos stay in this tab.</p>
      <form onSubmit={measure} onChange={clear}>
        <fieldset className="inputs" disabled={busy}>
          <label>Preset
            <select value={index} onChange={e => setIndex(Number(e.target.value))}>
              {filterOrder.slice(1).map(i => <option key={i} value={i}>{filters[i][0]}</option>)}
            </select>
          </label>
          <p>Keep the same crop and orientation within each pair. Different resolutions are OK. Turn off borders, date stamps and random leaks. Use identical preset settings throughout.</p>
          {rows.map((id, i) => <Pair key={id} title={`Training pair ${i + 1}`} id={id}
            remove={i ? () => { clear(); setRows(rows.filter(value => value !== id)); } : null} />)}
          <button type="button" className="add" onClick={() => { clear(); setRows([...rows, next.current++]); }}>+ Add training pair</button>
          <Pair title="Check pair · not used for training" id="check" />
          <button className="action download" type="submit">{busy ? 'Measuring…' : 'Fit and compare'}</button>
        </fieldset>
      </form>
      <div ref={status} tabIndex={-1} role="status">
        {error && <p className="notice">{error}</p>}
        {report && <section>
          <h2>{name} · Check results</h2>
          <p>{report.improved ? 'Lower color error on this scene. Review the images before applying.'
            : report.regressions.length ? `Correction withheld. Error increased for: ${report.regressions.map(key => metrics[key]).join(', ')}.`
            : 'Not enough color improvement on this scene. Try more varied training photos.'} This is not a verified camera match.</p>
          <div className="proofs">
            <Proof {...report.check} data={report.check.target} label="Reference" />
            <Proof {...report.check} data={report.check.base} label="Preset" />
            <Proof {...report.check} data={report.corrected} label="With correction" />
          </div>
          <table>
            <caption>Differences from the reference · lower is better</caption>
            <thead><tr><th>Measure</th><th>Preset</th><th>Corrected</th></tr></thead>
            <tbody>{Object.entries(metrics).map(([key, label]) =>
              <tr key={key}><th scope="row">{label}</th><td>{report.before[key].toFixed(2)}</td><td>{report.after[key].toFixed(2)}</td></tr>)}</tbody>
          </table>
          <p>Measured on a preview up to 384 px, in 8-bit levels. RGB is the average absolute channel error. Texture measures neighboring brightness changes, not film grain alone.</p>
          <p>To apply a correction, RGB error must fall by at least 10% and one level. No other error may rise by more than one level.</p>
          {report.improved && <>
            <p>The correction applies after the built-in preset, not directly to an original. It cannot match flash placement or leaks. Changing grain or lighting pauses it. It replaces any earlier correction for this look and clears on reload.</p>
            <div className="actions">
              <button className="action download" onClick={() => onApply(index, report.lut)}>Apply in editor</button>
              <button className="action" onClick={saveCube}>Download .cube</button>
            </div>
          </>}
        </section>}
      </div>
    </main>
  );
}
