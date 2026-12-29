import type { Content } from "../content/types";
import { starsFor } from "../engine/path";
import type { Profile } from "../model/types";
import { hubRealm, mapArtUrl, type Realm } from "./worldLayout";

const PLAQUES: { id: "story-woods" | "puzzle-peaks" | "number-wilds"; title: string; subjectLabel: string; x: string; y: string }[] = [
  { id: "story-woods", title: "Story Woods", subjectLabel: "Reading", x: "20%", y: "42%" },
  { id: "puzzle-peaks", title: "Puzzle Peaks", subjectLabel: "Logic", x: "50%", y: "24%" },
  { id: "number-wilds", title: "Number Wilds", subjectLabel: "Math", x: "80%", y: "44%" },
];

export function WorldHub({
  content,
  profile,
  onPick,
  onHero,
  onParent,
  onSwitchProfile,
  onResume,
}: {
  content: Content;
  profile: Profile;
  onPick: (subject: Realm) => void;
  onHero: () => void;
  onParent: () => void;
  onSwitchProfile: () => void;
  onResume?: () => void;
}) {
  return (
    <div className="world-hub" data-testid="world-hub">
      <img className="world-hub-art" src={mapArtUrl("world-hub-3path.jpg")} alt="" />
      <header className="world-hud hub-hud">
        <button type="button" className="secondary" data-testid="switch-profile" onClick={onSwitchProfile}>Switch Profile</button>
        <button type="button" className="secondary" data-testid="hub-armory" onClick={onHero}>
          Hero Armory · {profile.quest?.gold ?? 0} Gold
        </button>
        <button type="button" className="secondary" data-testid="hub-parent" onClick={onParent}>Parent</button>
      </header>
      {profile.live && onResume ? (
        <div className="hub-resume-row">
          <button type="button" className="play hub-resume" data-testid="resume-session" onClick={onResume}>Resume</button>
        </div>
      ) : null}
      <div className="hub-stage">
        {PLAQUES.map((plaque) => {
          const subject = hubRealm(plaque.id);
          const progress = realmProgress(content, profile, subject);
          return (
            <button
              key={plaque.id}
              type="button"
              className="realm-plaque"
              data-testid={`hub-${plaque.id}`}
              style={{ left: plaque.x, top: plaque.y }}
              onClick={() => onPick(subject)}
            >
              <strong>{plaque.title}</strong>
              <span>{plaque.subjectLabel}</span>
              <em>{progress.units} units · {progress.stars} stars</em>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function realmProgress(content: Content, profile: Profile, subject: Realm) {
  const units = content.units.filter((unit) => unit.subject === subject);
  const modules = units.flatMap((unit) => unit.modules);
  const done = units.filter((unit) => unit.modules.every((id) => profile.modules[id]?.complete)).length;
  const stars = modules.reduce((sum, id) => sum + (profile.modules[id]?.complete ? starsFor(profile.modules[id]?.best_score ?? 0, content.rules) : 0), 0);
  return { units: `${done}/${units.length}`, stars };
}
