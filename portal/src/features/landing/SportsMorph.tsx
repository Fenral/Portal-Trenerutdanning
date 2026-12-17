import styles from "./SportsMorph.module.css";

/**
 * Landingssidens illustrasjon: én strekfigur som morfes golfsving →
 * innebandyskudd → svømmetak. Poenget er selve løftet — ett løp, flere
 * idretter — vist som én kropp som skifter idrett, ikke tre separate ikoner.
 *
 * Motion: 13 s syklus = ~3,4 s hvile per positur og ~0,9 s overgang. SMIL på
 * `d`/`cx`/`cy`/`r` holder animasjonen i markup uten en eneste byte JS.
 *
 * SC 2.2.2: animasjonen varer lenger enn 5 s, så den må kunne stanses.
 * Pausekontrollen er en ren checkbox — `:has(:checked)` bytter til det samme
 * statiske triptyket som `prefers-reduced-motion` bruker, så pause og redusert
 * bevegelse deler én kodevei og null JS.
 *
 * All grafikk er `aria-hidden`: bildeteksten bærer betydningen som synlig tekst.
 */

/** Delt tidslinje for hver eneste `animate` — én kilde, ingen drift. */
const timing = {
  dur: "13s",
  repeatCount: "indefinite",
  calcMode: "spline",
  keyTimes: "0;0.26;0.333;0.593;0.667;0.927;1",
  keySplines:
    "0 0 1 1;0.45 0 0.25 1;0 0 1 1;0.45 0 0.25 1;0 0 1 1;0.45 0 0.25 1",
} as const;

/** Samme viewBox for morphen og hver enkeltpositur — figurene deler rom. */
const VIEW_BOX = "20 80 430 320";

/** De tre hvileposisjonene, hentet rett ut av morphens keyframes. */
const poses = [
  {
    name: "Golf",
    figure: (
      <>
        <path className={styles.limb} d="M 240 234 L 218 288 L 212 330" />
        <path className={styles.limb} d="M 266 182 L 292 212 L 312 244" />
        <path className={styles.limb} d="M 240 234 L 270 174" />
        <path className={styles.limb} d="M 240 234 L 264 288 L 274 330" />
        <circle className={styles.head} cx="292" cy="152" r="23" />
        <path
          className={styles.prop}
          d="M 312 244 L 320 296 L 324 322 L 352 328"
        />
        <path className={styles.limb} d="M 276 186 L 298 218 L 312 244" />
        <circle className={styles.ball} cx="374" cy="321" r="9" />
        <path className={styles.ground} d="M 40 330 L 430 330" />
      </>
    ),
  },
  {
    name: "Innebandy",
    figure: (
      <>
        <path className={styles.limb} d="M 228 250 L 186 290 L 152 322" />
        <path className={styles.limb} d="M 250 190 L 270 214 L 286 238" />
        <path className={styles.limb} d="M 228 250 L 258 182" />
        <path className={styles.limb} d="M 228 250 L 268 292 L 288 330" />
        <circle className={styles.head} cx="268" cy="158" r="23" />
        <path
          className={styles.prop}
          d="M 272 226 L 336 276 L 368 310 L 400 308"
        />
        <path className={styles.limb} d="M 260 196 L 296 234 L 330 270" />
        <circle className={styles.ball} cx="424" cy="318" r="12" />
        <circle className={styles.hole} cx="419.5" cy="313.5" r="2.5" />
        <circle className={styles.hole} cx="429" cy="317" r="2.5" />
        <circle className={styles.hole} cx="422" cy="323.5" r="2.5" />
        <path className={styles.ground} d="M 40 330 L 430 330" />
      </>
    ),
  },
  {
    name: "Svømming",
    figure: (
      <>
        <path className={styles.limb} d="M 196 258 L 150 244 L 108 252" />
        <path className={styles.limb} d="M 268 258 L 240 288 L 208 296" />
        <path className={styles.limb} d="M 196 258 L 268 250" />
        <path className={styles.limb} d="M 196 258 L 148 282 L 104 296" />
        <circle className={styles.head} cx="296" cy="246" r="23" />
        <path
          className={styles.prop}
          d="M 356 210 L 372 190 L 384 208 L 400 186"
        />
        <path className={styles.limb} d="M 272 244 L 300 200 L 344 218" />
        <circle className={styles.ball} cx="372" cy="240" r="6" />
        <path
          className={styles.wave}
          d="M 40 292 C 120 276 168 310 236 292 C 300 276 348 308 430 292"
        />
        <path
          className={styles.ground}
          d="M 40 262 C 110 244 160 282 226 262 C 292 242 340 282 430 262"
        />
      </>
    ),
  },
] as const;

export function SportsMorph() {
  return (
    <div className={styles.illustration}>
      <svg aria-hidden="true" className={styles.morph} viewBox={VIEW_BOX}>
        {/* bein bak */}
        <path className={styles.limb} d="M 240 234 L 218 288 L 212 330">
          <animate
            attributeName="d"
            {...timing}
            values="M 240 234 L 218 288 L 212 330;M 240 234 L 218 288 L 212 330;M 228 250 L 186 290 L 152 322;M 228 250 L 186 290 L 152 322;M 196 258 L 150 244 L 108 252;M 196 258 L 150 244 L 108 252;M 240 234 L 218 288 L 212 330"
          />
        </path>

        {/* arm bak */}
        <path className={styles.limb} d="M 266 182 L 292 212 L 312 244">
          <animate
            attributeName="d"
            {...timing}
            values="M 266 182 L 292 212 L 312 244;M 266 182 L 292 212 L 312 244;M 250 190 L 270 214 L 286 238;M 250 190 L 270 214 L 286 238;M 268 258 L 240 288 L 208 296;M 268 258 L 240 288 L 208 296;M 266 182 L 292 212 L 312 244"
          />
        </path>

        {/* overkropp */}
        <path className={styles.limb} d="M 240 234 L 270 174">
          <animate
            attributeName="d"
            {...timing}
            values="M 240 234 L 270 174;M 240 234 L 270 174;M 228 250 L 258 182;M 228 250 L 258 182;M 196 258 L 268 250;M 196 258 L 268 250;M 240 234 L 270 174"
          />
        </path>

        {/* bein foran */}
        <path className={styles.limb} d="M 240 234 L 264 288 L 274 330">
          <animate
            attributeName="d"
            {...timing}
            values="M 240 234 L 264 288 L 274 330;M 240 234 L 264 288 L 274 330;M 228 250 L 268 292 L 288 330;M 228 250 L 268 292 L 288 330;M 196 258 L 148 282 L 104 296;M 196 258 L 148 282 L 104 296;M 240 234 L 264 288 L 274 330"
          />
        </path>

        {/* hode */}
        <circle className={styles.head} cx="292" cy="152" r="23">
          <animate
            attributeName="cx"
            {...timing}
            values="292;292;268;268;296;296;292"
          />
          <animate
            attributeName="cy"
            {...timing}
            values="152;152;158;158;246;246;152"
          />
        </circle>

        {/* kølle → innebandykølle → vannsprut */}
        <path
          className={styles.prop}
          d="M 312 244 L 320 296 L 324 322 L 352 328"
        >
          <animate
            attributeName="d"
            {...timing}
            values="M 312 244 L 320 296 L 324 322 L 352 328;M 312 244 L 320 296 L 324 322 L 352 328;M 272 226 L 336 276 L 368 310 L 400 308;M 272 226 L 336 276 L 368 310 L 400 308;M 356 210 L 372 190 L 384 208 L 400 186;M 356 210 L 372 190 L 384 208 L 400 186;M 312 244 L 320 296 L 324 322 L 352 328"
          />
        </path>

        {/* arm foran */}
        <path className={styles.limb} d="M 276 186 L 298 218 L 312 244">
          <animate
            attributeName="d"
            {...timing}
            values="M 276 186 L 298 218 L 312 244;M 276 186 L 298 218 L 312 244;M 260 196 L 296 234 L 330 270;M 260 196 L 296 234 L 330 270;M 272 244 L 300 200 L 344 218;M 272 244 L 300 200 L 344 218;M 276 186 L 298 218 L 312 244"
          />
        </path>

        {/* ball → innebandyball (med hull) → vanndråpe */}
        <g transform="translate(374 321)">
          <animateTransform
            attributeName="transform"
            type="translate"
            {...timing}
            values="374 321;374 321;424 318;424 318;372 240;372 240;374 321"
          />
          <circle className={styles.ball} r="9">
            <animate attributeName="r" {...timing} values="9;9;12;12;6;6;9" />
          </circle>
          <g opacity="0">
            <animate
              attributeName="opacity"
              {...timing}
              values="0;0;1;1;0;0;0"
            />
            <circle className={styles.hole} cx="-4.5" cy="-4.5" r="2.5" />
            <circle className={styles.hole} cx="5" cy="-1" r="2.5" />
            <circle className={styles.hole} cx="-2" cy="5.5" r="2.5" />
          </g>
        </g>

        {/* ekstra bølge, kun i svømmeposituren */}
        <path
          className={styles.wave}
          d="M 40 292 C 120 276 168 310 236 292 C 300 276 348 308 430 292"
          opacity="0"
        >
          <animate attributeName="opacity" {...timing} values="0;0;0;0;1;1;0" />
        </path>

        {/* bakke → vannlinje */}
        <path
          className={styles.ground}
          d="M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330"
        >
          <animate
            attributeName="d"
            {...timing}
            values="M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330;M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330;M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330;M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330;M 40 262 C 110 244 160 282 226 262 C 292 242 340 282 430 262;M 40 262 C 110 244 160 282 226 262 C 292 242 340 282 430 262;M 40 330 C 130 330 190 330 250 330 C 320 330 370 330 430 330"
          />
        </path>

        {/* idrettsetikett */}
        <text className={styles.label} x="235" y="378" opacity="1">
          GOLF
          <animate attributeName="opacity" {...timing} values="1;1;0;0;0;0;1" />
        </text>
        <text className={styles.label} x="235" y="378" opacity="0">
          INNEBANDY
          <animate attributeName="opacity" {...timing} values="0;0;1;1;0;0;0" />
        </text>
        <text className={styles.label} x="235" y="378" opacity="0">
          SVØMMING
          <animate attributeName="opacity" {...timing} values="0;0;0;0;1;1;0" />
        </text>
      </svg>

      {/* Pauset eller redusert bevegelse: de tre positurene som triptyk.
          Etikettene er HTML-tekst, ikke SVG — de krymper ikke med figuren. */}
      <ul aria-hidden="true" className={styles.static}>
        {poses.map((pose) => (
          <li key={pose.name}>
            <svg viewBox={VIEW_BOX}>{pose.figure}</svg>
            <span>{pose.name}</span>
          </li>
        ))}
      </ul>

      <div className={styles.caption}>
        <p>Samme løp, tre idretter — golf, innebandy og svømming.</p>
        <label className={styles.pause}>
          <input className={styles.toggle} type="checkbox" />
          Pause bevegelsen
        </label>
        <span className="nivaa-status nivaa-status--neutral">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 7v5l3 2" />
            <circle cx="12" cy="12" r="9" />
          </svg>
          Pilot 2026
        </span>
      </div>
    </div>
  );
}
