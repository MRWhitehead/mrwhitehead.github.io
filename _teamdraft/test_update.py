import json
import shutil
import subprocess
import unittest

import update_results as ur

DRAFT = ur.read_draft(ur.SITE_FOLDER / "draft.csv")


def standings(w=10, l=10):
    return {pick["team"]: {"w": w, "l": l} for pick in DRAFT}


class DraftBoard(unittest.TestCase):
    def test_snake_draft_of_all_teams(self):
        self.assertEqual([p["pick"] for p in DRAFT], list(range(1, 31)))
        self.assertEqual(len({p["team"] for p in DRAFT}), 30)
        self.assertTrue(all(p["side"] in ("W", "L") for p in DRAFT))
        order = [p["player"] for p in DRAFT[:3]]
        for start in range(0, 30, 3):
            expected = order if start % 2 == 0 else order[::-1]
            self.assertEqual([p["player"] for p in DRAFT[start:start + 3]], expected)


class Espn(unittest.TestCase):
    def data(self, season="2026-27"):
        def entry(code, w, l):
            return {"team": {"abbreviation": code}, "stats": [{"name": "wins", "value": w}, {"name": "losses", "value": l}]}
        entries = [entry("LAC", 6.0, 27.0), entry("LAL", 25.0, 8.0), entry("UTAH", 9.0, 25.0)]
        return {"children": [{"standings": {"seasonDisplayName": season, "entries": entries}}]}

    def test_codes_and_los_angeles_teams(self):
        teams = ur.parse_espn(self.data(), "2026-27")
        self.assertEqual(teams, {"LAC": {"w": 6, "l": 27}, "LAL": {"w": 25, "l": 8}, "UTA": {"w": 9, "l": 25}})

    def test_wrong_season(self):
        with self.assertRaises(ValueError):
            ur.parse_espn(self.data("2025-26"), "2026-27")


class Checks(unittest.TestCase):
    def test_good_standings(self):
        ur.check(standings(), DRAFT, {})
        ur.check(standings(11, 11), DRAFT, standings())

    def test_bad_standings(self):
        missing = standings()
        del missing["LAC"]
        for teams, previous in [
            (missing, {}),
            (standings(10, 11), {}),
            (standings(42, 42), {}),
            (standings(9, 9), standings()),
        ]:
            with self.assertRaises(ValueError):
                ur.check(teams, DRAFT, previous)


class Scoring(unittest.TestCase):
    def test_points_follow_the_side_picked(self):
        picks, _ = ur.score(DRAFT, standings(12, 8))
        self.assertTrue(all(p["points"] == (12 if p["side"] == "W" else 8) for p in picks))

    def test_tied_picks_share_the_better_rank(self):
        picks, _ = ur.score(DRAFT, standings())
        self.assertEqual([p["value"] for p in picks], list(range(30)))

    def test_games_in_hand_do_not_hurt_value(self):
        teams = standings()
        teams["OKC"] = {"w": 9, "l": 1}
        picks, _ = ur.score(DRAFT, teams)
        self.assertEqual(picks[0]["value"], 0)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_page_gives_the_same_scores(self):
        teams = json.loads((ur.SITE_FOLDER / "results.json").read_text())["teams"]
        script = """
            const fs = require('fs'), app = require('./app.js');
            const teams = JSON.parse(fs.readFileSync('results.json')).teams;
            const {picks, players} = app.score(app.parseDraft(fs.readFileSync('draft.csv', 'utf8')), teams);
            console.log(JSON.stringify({values: picks.map(p => p.value),
              totals: Object.fromEntries(players.map(p => [p.name, p.points]))}));"""
        out = subprocess.run(["node", "-e", script], cwd=ur.SITE_FOLDER, capture_output=True, text=True, check=True)
        page = json.loads(out.stdout)
        picks, totals = ur.score(DRAFT, teams)
        self.assertEqual(page, {"values": [p["value"] for p in picks], "totals": totals})


if __name__ == "__main__":
    unittest.main()
