from pathlib import Path
import unittest


SKILLS = Path(__file__).resolve().parents[1] / "skills"
FIXING = (SKILLS / "fixing-bug/SKILL.md").read_text()
COLLECTING = (SKILLS / "collecting-requirements/SKILL.md").read_text()
PREPARING = (SKILLS / "preparing-work/SKILL.md").read_text()
IMPLEMENTING = (SKILLS / "implementing-work/SKILL.md").read_text()


class FixingBugScopeGateTests(unittest.TestCase):
    def test_single_small_and_batch_repairs_all_display_the_complete_chat_proposal(self):
        intake = FIXING.split("## 按原执行 Wiki 开工", 1)[0]
        normal = intake.split("明确要求保存时，沿用同一正文", 1)[0]
        self.assertRegex(normal, r"普通.*修复这个 Bug.*的 `SESSION`")
        self.assertIn("单个 Bug、小修复和批量修复均须在会话展示完整修复方案", normal)
        display = normal.index("在会话展示完整方案")
        approval = normal.index("用户确认按整稿修复后", display)
        self.assertIn("回归验收及本轮实际写入和交付动作", normal[display:approval])
        self.assertIn("默认会话修复不查执行 Wiki 目录", normal[approval:])
        self.assertIn("交给 [implementing-work]", normal[approval:])

    def test_requested_wiki_save_has_its_own_preview_and_confirmation(self):
        intake = FIXING.split("## 按原执行 Wiki 开工", 1)[0]
        storage = intake.split("明确要求保存时，沿用同一正文", 1)[1]
        preview = storage.index("只读 `PLAN`")
        shown = storage.index("保存目标、确切版本及回链", preview)
        saved = storage.index("确认后逐 Bug `SAVE → READ`", shown)
        started = storage.index("进入 `START`", saved)
        self.assertIn("仅确认保存时返回链接及新会话启动指令", storage[saved:started])

    def test_worktree_selection_stays_in_preparation(self):
        self.assertIn("仅收到这些选择的会话仍处于只读准备阶段", FIXING)
        self.assertIn("继续准备并展示完整方案", COLLECTING)
        preflight = " ".join(PREPARING.split())
        self.assertIn("chooses the working location, branch or delivery options keeps the definition `PENDING`", preflight)
        pre_edit = IMPLEMENTING.split("## 1. Verify the approved input", 1)[1].split("## 2.", 1)[0]
        pre_edit = " ".join(pre_edit.split())
        self.assertIn("working-location choice leaves the session in preparation", pre_edit)
        self.assertIn("for a missing preview or confirmation before any branch/worktree creation", pre_edit)

    def test_only_view_stops_and_chat_execution_binds_the_current_approval(self):
        self.assertIn("明确“只在会话看”时展示后结束", FIXING)
        implementing = " ".join(IMPLEMENTING.split())
        self.assertIn("For a Bug in the default `SESSION` mode", implementing)
        self.assertIn("shown in the current conversation and the user's confirmation of that proposal and its operations", implementing)

    def test_shared_branch_creation_keeps_the_confirmed_bug_order(self):
        self.assertIn("仅该 Bug 的动作为 `CREATE`", FIXING)
        self.assertIn("后项写 `USE_EXISTING`", FIXING)
        self.assertIn("共享分支的后项等前项的所选终点就绪后再实施", FIXING)

    def test_legacy_checklist_is_not_an_entry_point(self):
        self.assertFalse((SKILLS / "fixing-bug/references/legacy-execution.md").exists())
        for text in (FIXING, COLLECTING, PREPARING, IMPLEMENTING):
            self.assertNotIn("legacy-execution.md", text)
            self.assertNotIn("六列清单", text)


if __name__ == "__main__":
    unittest.main()
