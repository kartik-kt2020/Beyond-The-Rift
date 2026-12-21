import Phaser from 'phaser';

export const CRIT_MULTIPLIER = 1.65;
export const BASE_CRIT_CHANCE = 0.05;
export const CRIT_CHANCE_PER_LUCK = 0.015;

export interface DamageRollInput {
  baseDamage: number;
  luck: number;
  bonusMultiplier?: number;
  forceCrit?: boolean;
  varianceRange?: number;
}

export interface DamageRollResult {
  damage: number;
  isCrit: boolean;
  critChance: number;
}

export function calculateCritChance(luck: number): number {
  return Math.min(0.95, Math.max(0, BASE_CRIT_CHANCE + luck * CRIT_CHANCE_PER_LUCK));
}

export function rollDamage(input: DamageRollInput): DamageRollResult {
  const {
    baseDamage,
    luck,
    bonusMultiplier = 1,
    forceCrit = false,
    varianceRange = 0.14,
  } = input;

  const critChance = calculateCritChance(luck);
  const isCrit = forceCrit || Math.random() < critChance;
  const variance = 1 - varianceRange / 2 + Math.random() * varianceRange;
  const damage = Math.max(
    1,
    Math.round(baseDamage * bonusMultiplier * variance * (isCrit ? CRIT_MULTIPLIER : 1)),
  );

  return { damage, isCrit, critChance };
}

export function mitigateIncomingDamage(rawDamage: number, def: number): number {
  const factor = 100 / (100 + Math.max(0, def) * 3.5);
  return Math.max(1, Math.round(rawDamage * factor));
}

export function getResonanceAttackSpeedMultiplier(stacks: number): number {
  return 1 + Math.max(0, Math.min(5, stacks)) * 0.06;
}

export function getResonanceDamageMultiplier(stacks: number): number {
  return 1 + Math.max(0, Math.min(5, stacks)) * 0.08;
}

export function getMaxKineticCharge(maxHp: number): number {
  return Math.max(1, Math.round(maxHp * 0.5));
}

export function triggerMicroShake(
  scene: Phaser.Scene,
  intensity = 0.005,
  durationMs = 95,
): void {
  scene.cameras.main.shake(durationMs, intensity, false);
}

export type FloatingTextStyle =
  | 'normal'
  | 'crit'
  | 'playerHit'
  | 'shield'
  | 'mp'
  | 'xp'
  | 'gold'
  | 'status';

export interface FloatingDamageOptions {
  style?: FloatingTextStyle;
  color?: string;
  fontSize?: number;
  offsetX?: number;
  riseY?: number;
  durationMs?: number;
}

export function spawnDamageNumber(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  options: FloatingDamageOptions = {},
): Phaser.GameObjects.Text {
  const style = options.style ?? 'normal';

  let color = '#ffffff';
  let stroke = '#0f172a';
  let fontSize = 15;
  let strokeThickness = 4;
  let riseY = 34;
  let durationMs = 650;
  let startScale = 1.08;

  switch (style) {
    case 'crit':
      color = '#fbbf24';
      stroke = '#7c2d12';
      fontSize = 22;
      strokeThickness = 5;
      riseY = 46;
      durationMs = 780;
      startScale = 1.42;
      break;
    case 'playerHit':
      color = '#fb7185';
      stroke = '#4c0519';
      fontSize = 16;
      strokeThickness = 4;
      riseY = 32;
      durationMs = 680;
      startScale = 1.2;
      break;
    case 'shield':
      color = '#f8fafc';
      stroke = '#334155';
      fontSize = 13;
      strokeThickness = 4;
      riseY = 28;
      durationMs = 620;
      startScale = 1.1;
      break;
    case 'mp':
      color = '#38bdf8';
      stroke = '#082f49';
      fontSize = 13;
      strokeThickness = 4;
      riseY = 34;
      durationMs = 740;
      break;
    case 'xp':
      color = '#7dd3fc';
      stroke = '#0f172a';
      fontSize = 12;
      strokeThickness = 3;
      riseY = 32;
      durationMs = 720;
      break;
    case 'gold':
      color = '#fde047';
      stroke = '#422006';
      fontSize = 12;
      strokeThickness = 3;
      riseY = 30;
      durationMs = 720;
      break;
    case 'status':
      color = '#f8fafc';
      stroke = '#0f172a';
      fontSize = 14;
      strokeThickness = 4;
      riseY = 36;
      durationMs = 780;
      startScale = 1.15;
      break;
    default:
      break;
  }

  if (options.color) color = options.color;
  if (options.fontSize) fontSize = options.fontSize;
  if (options.riseY) riseY = options.riseY;
  if (options.durationMs) durationMs = options.durationMs;

  const jitterX =
    options.offsetX !== undefined
      ? options.offsetX
      : Phaser.Math.Between(-12, 12);

  const label = scene.add
    .text(x + jitterX, y, text, {
      fontFamily: '"Courier New", "Consolas", ui-monospace, monospace',
      fontSize: `${fontSize}px`,
      fontStyle: 'bold',
      color,
      stroke,
      strokeThickness,
      shadow: {
        offsetX: 2,
        offsetY: 2,
        color: 'rgba(0, 0, 0, 0.72)',
        blur: 0,
        fill: true,
        stroke: true,
      },
    })
    .setOrigin(0.5)
    .setScale(startScale)
    .setDepth(2200);

  if (style === 'crit') {
    scene.tweens.add({
      targets: label,
      scale: 1,
      duration: 140,
      ease: 'Back.Out',
    });
  }

  scene.tweens.add({
    targets: label,
    y: y - riseY,
    alpha: { from: 1, to: 0 },
    duration: durationMs,
    ease: 'Cubic.Out',
    onComplete: () => {
      label.destroy();
    },
  });

  return label;
}
