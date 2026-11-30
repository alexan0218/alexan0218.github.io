import { Icon } from '@/os/icons';
import { useWindows } from '@/os/store/windows';
import './about.css';

const RESUME = '/legacy/files/Alex_Resume_20190213.pdf';

const earlier = [
  { role: 'Computer vision engineer intern', org: 'SF Technology', place: 'Shenzhen', when: 'Summer 2018', note: 'Real-time traffic sign detection and classification.' },
  { role: 'Software development engineer intern', org: 'Rakuten', place: 'Tokyo', when: 'Summer 2017', note: 'Back-end services and internal tools.' },
  { role: 'Teaching and research assistant', org: 'Georgia Tech', place: 'Atlanta', when: 'Undergrad', note: 'College of Computing.' },
];

export default function About() {
  const open = useWindows((s) => s.open);
  return (
    <article className="about">
      <header className="about-hero">
        <div className="about-photo" role="img" aria-label="Antelope Canyon, Arizona, 2017" />
        <div>
          <h1>Jihai “Alex” An</h1>
          <p className="about-role">Software engineer</p>
          <p>
            I studied computer science at Georgia Tech and Cornell, built back-end tools at Rakuten in Tokyo, and worked on real-time
            sign detection at SF Technology in Shenzhen.
          </p>
          <p>
            Away from the keyboard: snowboarding, an old BMX and skate habit, hip-hop on repeat, and a camera roll full of sunsets. Most
            wallpapers on this site are from that camera roll.
          </p>
          <div className="about-links">
            <button className="btn primary" onClick={() => open('timemachine', { path: RESUME })}>
              <Icon name="doc" size={17} /> Resume
            </button>
            <a className="btn" href="https://github.com/alexan0218" target="_blank" rel="noreferrer">
              <Icon name="code" size={17} /> GitHub
            </a>
            <button className="btn" onClick={() => open('tomato')}>
              <Icon name="tomato" size={17} /> Try the focus timer
            </button>
          </div>
        </div>
      </header>

      <section className="about-section" aria-labelledby="earlier">
        <h2 id="earlier">Earlier</h2>
        <ul className="about-list">
          {earlier.map((e) => (
            <li key={e.org}>
              <div>
                <b>{e.role}</b>
                <span>
                  {e.org}, {e.place}
                </span>
              </div>
              <p>{e.note}</p>
              <time>{e.when}</time>
            </li>
          ))}
        </ul>
      </section>

      <section className="about-section" aria-labelledby="site">
        <h2 id="site">About this site</h2>
        <p className="about-note">
          It works like a small tablet OS: open apps, move windows, and long-press an icon to rearrange the home screen. The 2019 site
          still lives in <button className="inline-link" onClick={() => open('timemachine')}>Time Machine</button>.
        </p>
      </section>
    </article>
  );
}
