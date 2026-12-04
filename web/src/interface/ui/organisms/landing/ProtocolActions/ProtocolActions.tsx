import { ComingSoon } from '../../../atoms/ComingSoon/ComingSoon';
import { Plate } from '../Plate/Plate';
import { PROTOCOL_ACTIONS } from '../actionItems';
import styles from './ProtocolActions.module.css';

export function ProtocolActions() {
  return (
    <Plate index={5} numeral="V" title="What you can do with STARR.">
      <p>Every action is a contract call. The app wires up the ones marked with a link; the rest work onchain and reach the app next.</p>
      <ul className={styles.list}>
        {PROTOCOL_ACTIONS.map((action) => (
          <li key={action.id} id={action.id} className={styles.row}>
            <p className={styles.role}>{action.role}</p>
            <h3 className={styles.title}>{action.title}</h3>
            <dl className={styles.facts}>
              <dt>You do</dt>
              <dd>{action.does}</dd>
              <dt>You pay or earn</dt>
              <dd>{action.money}</dd>
              <dt>Contract call</dt>
              <dd className={styles.call}>{action.call}</dd>
            </dl>
            {action.app ? (
              <a className={styles.link} href={action.app.href}>
                {action.app.label}
              </a>
            ) : (
              <ComingSoon capability="comingSoon" />
            )}
          </li>
        ))}
      </ul>
    </Plate>
  );
}
