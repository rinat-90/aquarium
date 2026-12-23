import { Icon, type IconName } from './Icon';

type Props = {
  icon?: IconName;
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

/** A setting that is on or off, and changes at once. The whole row can be pressed. */
export function SwitchRow({ icon, label, on, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="ui-switch-row"
      onClick={() => onChange(!on)}
    >
      {icon && <Icon name={icon} />}
      <span>{label}</span>
      <i className="ui-switch" aria-hidden="true" />
    </button>
  );
}
