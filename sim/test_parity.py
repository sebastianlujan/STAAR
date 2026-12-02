import json
import unittest

import parity
import risk


class ParityFixtureTest(unittest.TestCase):
    def test_committed_fixture_matches_the_model(self):
        # Fails when risk.py or the path changes without `python3 sim/parity.py`, so Solidity and Python cannot drift
        self.assertEqual(parity.FIXTURE.read_text(), parity.fixture())

    def test_fixture_grades_away_from_the_edges(self):
        doc = json.loads(parity.fixture())
        self.assertEqual(len(doc['market']), parity.DAYS)
        self.assertGreaterEqual(parity.DAYS - 1, risk.MIN_SAMPLES)  # notch_of(sigma, 0) below checks no +1 applied
        # 1% from every band edge, so the Solidity tolerance can never change the notch
        sigma = doc['sigma'] / 1e18
        self.assertTrue(all(abs(sigma / edge - 1) > 0.01 for edge in risk.BAND_EDGES))
        self.assertEqual(doc['notch'], risk.notch_of(sigma, 0))


if __name__ == '__main__':
    unittest.main()
