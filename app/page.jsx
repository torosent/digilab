'use client';

import { useEffect, useRef, useState } from 'react';
import { filterOrder, filters, hasEdits, presetEffects, renderLook } from './filters';
import { accepted, openPhoto, exportPhoto, download } from './images';
import Calibration from './Calibration';
import PhotoView from './PhotoView';
import Effects, { Slider } from './Effects';

const collections = [...new Set(filterOrder.slice(1).map(i => filters[i][2]))];

function Thumbnail({ source, index, active, onSelect, lut }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (source) renderLook(source.thumb, canvas.current, index, 100, lut);
  }, [source, index, lut]);
  return (
    <button className="preset" aria-pressed={active} onClick={onSelect}>
      <canvas width="300" height="200" ref={canvas} aria-hidden="true" />
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>
      {filters[index][0]}
    </button>
  );
}

export default function Editor() {
  const picker = useRef(null);
  const preview = useRef(null);
  const sheet = useRef(null);
  const request = useRef(0);
  const [source, setSource] = useState(null);
  const [group, setGroup] = useState('');
  const [index, setIndex] = useState(0);
  const [strength, setStrength] = useState(0);
  const [effects, setEffects] = useState(() => presetEffects(0));
  const [stamp, setStamp] = useState(null);
  const [showEffects, setShowEffects] = useState(false);
  const [compare, setCompare] = useState(false);
  const [busy, setBusy] = useState('Opening sample…');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const invalidDate = stamp?.date === '';
  const edited = hasEdits(index, strength, effects, stamp);
  const onlyGrain = !index && effects.grain > 0 && !stamp && !effects.flash && !effects.leak && !effects.bloom && !effects.vignette;
  const currentLook = index || !edited ? filters[index][0] : onlyGrain ? 'Original + grain' : 'Original + effects';
  const [saving, setSaving] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [corrections, setCorrections] = useState({});
  const defaults = presetEffects(index);
  const customEffects = Object.keys(effects).some(key => defaults[key] !== effects[key]);
  const lut = customEffects ? undefined : corrections[index];

  async function load(file) {
    const id = ++request.current;
    const sample = !file;
    setError('');
    setBusy(file ? 'Opening photo…' : 'Opening sample…');
    try {
      if (!file) {
        const response = await fetch('/frame.jpg');
        if (!response.ok) throw new Error('The sample could not load. Choose a photo to start.');
        file = new File([await response.blob()], 'sample.jpg', { type: 'image/jpeg' });
      }
      const next = await openPhoto(file);
      if (id !== request.current) {
        next.image.close();
        return;
      }
      setSource({ ...next, sample, id });
      setCompare(false);
    } catch (err) {
      if (id === request.current) setError(err.message || 'Could not open this photo. Try another file.');
    } finally {
      if (id === request.current) setBusy('');
    }
  }

  useEffect(() => {
    load();
    return () => { request.current++; };
  }, []);
  useEffect(() => () => source?.image.close(), [source]);

  useEffect(() => {
    if (!source) return;
    const frame = requestAnimationFrame(() => {
      if (compare) renderLook(source.preview, preview.current, 0);
      else renderLook(source.preview, preview.current, index, strength, lut, effects, stamp?.date ? stamp : null);
    });
    return () => cancelAnimationFrame(frame);
  }, [source, compare, index, strength, lut, effects, stamp]);

  function adjust(key, value) {
    setCompare(false);
    setEffects(current => ({ ...current, [key]: value }));
  }

  function select(next) {
    setIndex(next);
    setStrength(next ? 100 : 0);
    setEffects(presetEffects(next));
    setCompare(false);
    if (!next) sheet.current.scrollTop = 0;
  }

  async function save() {
    if (!source || busy || saving || invalidDate) return;
    setError('');
    if (!edited) {
      download(source.file);
      return;
    }
    setSaving(true);
    try {
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      download(await exportPhoto(source, index, strength, lut, effects, stamp));
    } catch {
      setError('Could not save at full resolution. Your edit is still here. Try again or use a device with more memory.');
    } finally {
      setSaving(false);
    }
  }

  function drop(event) {
    event.preventDefault();
    setDragging(false);
    if (saving) return;
    const files = event.dataTransfer.files;
    if (files.length !== 1) setError('Choose one photo at a time.');
    else load(files[0]);
  }

  const sample = !source || source.sample;
  function applyCorrection(next, table) {
    setCorrections({ ...corrections, [next]: table });
    setGroup('');
    setShowEffects(false);
    select(next);
    setCalibrating(false);
    requestAnimationFrame(() => {
      const selected = sheet.current.querySelector('[aria-pressed=true]');
      sheet.current.scrollTop = selected.offsetTop - 6;
      window.scrollTo(0, 0);
    });
  }

  return (
    <div className={dragging ? 'editor drag' : 'editor'} onDrop={calibrating ? undefined : drop}
      onDragOver={calibrating ? undefined : e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}>
      <div className="bar">
        <header>
          <h1><svg viewBox="0 0 48 36" aria-hidden="true"><path d="M4 6h7l3-5h17l4 5h9q4 0 4 4v21q0 4-4 4H4q-4 0-4-4V10q0-4 4-4Z"/><circle cx="24" cy="20" r="11" fill="var(--paper)"/><circle cx="24" cy="20" r="7.5"/><path fill="var(--paper)" d="M37 10h7v3h-7z"/></svg>DigiLab</h1>
          {calibrating ? <button className="action" onClick={() => setCalibrating(false)}>Back to editor</button> : <>
          <input type="file" hidden ref={picker} accept={accepted}
            onChange={e => { const file = e.target.files[0]; e.target.value = ''; if (file) load(file); }} />
          <button className="action" onClick={() => picker.current.click()} disabled={saving}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5"/></svg>
            {sample ? 'Choose photo' : 'Change photo'}
          </button>
          <button className="action download" onClick={save} disabled={!source || !!busy || saving || invalidDate} aria-describedby="exportInfo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/></svg>
            <span>Download<span className="suffix">{edited ? ' PNG' : ' original'}</span></span>
          </button>
          </>}
        </header>
      </div>
      <div role="status" className="notice">{saving ? 'Preparing full-resolution PNG…' : busy || error}</div>
      {calibrating && <Calibration initial={index} onApply={applyCorrection} />}
      <main hidden={calibrating}>
        <figure>
          <PhotoView key={source?.id} compare={compare}>
            <canvas ref={preview} width={source?.preview.width || 1600} height={source?.preview.height || 1066}
              role="img" aria-label={compare || !edited ? 'Original photo' : `${currentLook}, ${index ? `strength ${strength}%, ` : ''}grain ${effects.grain}%${stamp?.date ? `, dated ${stamp.date}` : ''}`} />
          </PhotoView>
          {source && <figcaption>
            <span id="filename">{sample ? 'Sample photo' : source.file.name}</span>
            <span id="dimensions">{source.image.width} × {source.image.height} px</span>
            <strong>{currentLook}</strong>
            <span id="exportInfo">{invalidDate ? 'Choose a valid date in Effects or turn off the date stamp.' : edited ? 'Full resolution · Lossless PNG' : `Original ${source.format} · Keeps metadata, including any location`}</span>
          </figcaption>}
        </figure>
        <aside aria-label="Photo controls" inert={!source || saving}>
          <div className="tools">
            <div className="panels" role="group" aria-label="Editing panel">
              <button aria-pressed={!showEffects} onClick={() => setShowEffects(false)}>Filters</button>
              <button aria-pressed={showEffects} onClick={() => setShowEffects(true)}>Effects</button>
            </div>
            <button aria-pressed={compare} disabled={!edited} onClick={() => setCompare(!compare)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M8 5H4q-1 0-1 1v12q0 1 1 1h4m8 0h4q1 0 1-1V6q0-1-1-1h-4"/></svg>
              {compare ? 'Show edit' : 'Compare'}
            </button>
            <button disabled={!index && !edited} onClick={() => { setStamp(null); select(0); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/></svg>Reset
            </button>
          </div>
          <select hidden={showEffects} aria-label="Filter collection" value={group} onChange={e => { setGroup(e.target.value); sheet.current.scrollTop = 0; }}>
            <option value="">All looks ({filters.length - 1})</option>
            {collections.map(name => <option key={name} value={name}>{name} ({filters.filter(f => f[2] === name).length})</option>)}
          </select>
          <div hidden={showEffects} className="strip" ref={sheet} role="group" aria-label="Filter choices">
            {filterOrder.map(i => (!i || !group || filters[i][2] === group) &&
              <Thumbnail key={i} source={source} index={i} active={index === i} lut={corrections[i]} onSelect={() => select(i)} />)}
          </div>
          {showEffects && <Effects effects={effects} adjust={adjust} disabled={!!index && !strength}
            stamp={stamp} updateStamp={next => { setCompare(false); setStamp(next); }} />}
          <div className="adjustments sliders">
            <Slider id="amount" label="Strength" value={strength} disabled={!index}
              onChange={value => { setCompare(false); setStrength(value); }} />
            <Slider id="grain" label="Grain" value={effects.grain} disabled={!!index && !strength}
              onChange={value => adjust('grain', value)} />
          </div>
          <p className="description">{showEffects
            ? index ? 'Strength blends the look and its effects. The date stamp stays at full brightness.' : 'Effects apply directly to Original. Reset clears all edits.'
            : !index && edited ? 'Effects applied without a color filter.' : filters[index][1]}</p>
          <div className="calibration-link">
            <span>{index ? 'Approximation' : edited ? 'Effects only' : 'Unfiltered'}{corrections[index] && (lut ? ' · local correction' : ' · correction paused for custom effects')}</span>
            {corrections[index] && <button onClick={() => setCorrections({ ...corrections, [index]: undefined })}>Remove</button>}
            <button onClick={() => { setCalibrating(true); setError(''); window.scrollTo(0, 0); }} disabled={!!busy}>Calibrate a look</button>
          </div>
        </aside>
      </main>
      <footer>JPEG, PNG, WebP or HEIC · Up to 25 MB and 25 MP</footer>
    </div>
  );
}
