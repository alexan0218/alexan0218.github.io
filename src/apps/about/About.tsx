import { Icon } from '@/os/icons';
import './about.css';

const RESUME = '/files/Jihai-An-Resume.pdf';

const experience = [
  {
    role: 'Software Development Engineer II',
    org: 'Amazon, Shopping Videos',
    place: 'Seattle',
    when: '2022 – now',
    note: 'Generative-AI shopping guide videos, video uploads built into how sellers create products, and the services that ingest and update videos at scale.',
  },
  {
    role: 'Software Development Engineer',
    org: 'Amazon, Dynamic Configuration',
    place: 'Seattle',
    when: '2020 – 2022',
    note: 'Built the first web portal for a critical internal configuration store, replacing a command-line-only workflow.',
  },
  {
    role: 'Member of Technical Staff',
    org: 'Cohesity',
    place: 'San Jose',
    when: '2020',
    note: 'Monitoring and health alerting for a distributed file system.',
  },
];

const education = [
  { role: 'M.Eng. in Computer Science', org: 'Cornell University', place: 'Ithaca', when: '2019', note: '' },
  { role: 'B.S. in Computer Science, Highest Honor', org: 'Georgia Institute of Technology', place: 'Atlanta', when: '2018', note: '' },
];

type Entry = (typeof experience)[number];

function List({ items }: { items: Entry[] }) {
  return (
    <ul className="about-list">
      {items.map((e) => (
        <li key={e.role + e.org}>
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
  );
}

export default function About() {
  return (
    <article className="about">
      <header className="about-hero">
        <div className="about-photo" role="img" aria-label="Antelope Canyon, Arizona, 2017" />
        <div>
          <h1>Jihai “Alex” An</h1>
          <p className="about-role">Software engineer at Amazon · Seattle</p>
          <p>
            I build back-end systems and internal tools. Since 2022 I’ve worked on shopping videos at Amazon: how sellers upload them,
            how they reach shoppers, and lately a generative-AI pipeline that turns existing product videos into short narrated shopping
            guides, about 10,000 a day.
          </p>
          <p>
            I studied computer science at Georgia Tech and Cornell. Away from the keyboard: snowboarding, an old BMX and skate habit,
            hip-hop on repeat, and a camera roll full of sunsets.
          </p>
          <div className="about-links">
            <a className="btn primary" href={RESUME} target="_blank" rel="noreferrer">
              <Icon name="doc" size={17} /> Resume
            </a>
            <a className="btn" href="https://www.linkedin.com/in/anjihaialex" target="_blank" rel="noreferrer">
              <Icon name="globe" size={17} /> LinkedIn
            </a>
            <a className="btn" href="https://github.com/alexan0218" target="_blank" rel="noreferrer">
              <Icon name="code" size={17} /> GitHub
            </a>
          </div>
        </div>
      </header>

      <section className="about-section" aria-labelledby="about-exp">
        <h2 id="about-exp">Experience</h2>
        <List items={experience} />
      </section>

      <section className="about-section" aria-labelledby="about-edu">
        <h2 id="about-edu">Education</h2>
        <List items={education} />
      </section>
    </article>
  );
}
