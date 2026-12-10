from pathlib import Path
import unittest


SKILLS = Path(__file__).resolve().parents[1] / "skills"
FIXING = (SKILLS / "fixing-bug/SKILL.md").read_text()
PREPARING = (SKILLS / "preparing-work/SKILL.md").read_text()
BRANCH_RULES = (SKILLS / "preparing-work/references/collection-and-branch.md").read_text()
IMPLEMENTING = (SKILLS / "implementing-work/SKILL.md").read_text()
SUBMITTING = (
    (SKILLS / "submitting-for-test/SKILL.md").read_text()
    + "\n"
    + (SKILLS / "submitting-for-test/references/execution-procedure.md").read_text()
)
DEPLOYMENT = (SKILLS / "submitting-for-test/references/deployment-and-confirmation.md").read_text()
GOING_LIVE = (SKILLS / "going-live/SKILL.md").read_text()


class BugFlowStateAndConfirmationTests(unittest.TestCase):
    def test_continue_reuses_branch_and_preserves_waiting_test_owner(self):
        self.assertIn("逐 Bug 复用原分支", FIXING)
        self.assertIn("遇到已经待测试的 Bug 保留原处理人", FIXING)
        self.assertIn("Use `CONTINUE`", PREPARING)
        self.assertIn("Never derive a second branch", BRANCH_RULES)
        self.assertIn("SKIPPED_ALREADY_WAITING_TEST", IMPLEMENTING)

    def test_record_is_drafted_during_implementation_and_published_at_endpoint(self):
        self.assertIn("bug-repair-owner.md", IMPLEMENTING)
        self.assertIn("bug-repair-record.md", FIXING)
        self.assertIn("status/owner gate, not a comment write/readback", IMPLEMENTING)
        self.assertIn("完成评审与所需的单条修复记录后停在人工检查", FIXING)
        self.assertIn("交付、提测 Wiki 和回链通过后发表/复用单条记录", FIXING)
        reviewer = (SKILLS / "implementing-work/agents/change-reviewer.md").read_text()
        self.assertNotRegex(reviewer, r"\bstart(?:-record)? readbacks?\b")
        self.assertIn("status/owner readbacks", reviewer)

    def test_submission_uses_the_current_plan_or_independent_delivery_authority(self):
        self.assertIn("已选择并授权提测", FIXING)
        self.assertIn("本轮仅要求交付", FIXING)
        self.assertIn("../submitting-for-test/SKILL.md#提测指令与结果", FIXING)
        self.assertIn("## 提测指令与结果", SUBMITTING)
        self.assertIn("Select `DEPLOY`; preserve an explicit `SKIP`", DEPLOYMENT)
        self.assertIn("SKIPPED_BY_INTENT", DEPLOYMENT)
        self.assertIn("一份完整 `SubmissionPlan`", DEPLOYMENT)
        self.assertIn("按已授权规则派生的提交 SHA", DEPLOYMENT)
        self.assertIn("模板补全，不要求再次确认", DEPLOYMENT)

    def test_deployment_and_wiki_registration_keep_order(self):
        deployment = SUBMITTING.index("deployment gate through `jenkins-mcp`")
        wiki = SUBMITTING.index("execute the authorized Wiki plan")
        repair_record = SUBMITTING.index("9. For a Bug only")
        status = SUBMITTING.lower().index("apply the status policy")
        self.assertLess(deployment, wiki)
        self.assertLess(wiki, repair_record)
        self.assertLess(repair_record, status)
        self.assertIn("blocks every later Wiki/TAPD write", SUBMITTING)

    def test_go_live_and_cleanup_have_their_own_current_authorization(self):
        self.assertIn("明确需要上线时再进入", FIXING)
        self.assertIn("going-live/SKILL.md", FIXING)
        self.assertIn("AWAITING_MERGE", GOING_LIVE)
        self.assertIn("合并授权不包含清理", GOING_LIVE)


if __name__ == "__main__":
    unittest.main()
