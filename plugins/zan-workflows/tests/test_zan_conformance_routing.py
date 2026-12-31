from pathlib import Path
import unittest


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
SKILLS = PLUGIN_ROOT / "skills"


class ZanConformanceRoutingTests(unittest.TestCase):
    def test_single_conformance_reference_exists(self):
        conformance = SKILLS / "merge-request-review/references/zan-conformance.md"
        self.assertTrue(conformance.is_file())
        self.assertIn("classify-adoption", conformance.read_text())

    def test_dev_plan_and_submit_reuse_zan_conformance(self):
        targets = [
            ("skills/collecting-requirements/SKILL.md", "StandardAdoption"),
            ("skills/collecting-requirements/SKILL.md", "task-routing.yaml"),
            ("skills/collecting-requirements/SKILL.md", "contract:check"),
            ("skills/executing-tapd-plan/references/executing.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/implementing-work/references/development-rules.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/implementing-work/references/development-rules.md", "typeCheckCommand"),
            ("skills/implementing-work/agents/task-implementer.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/implementing-work/references/implementation-and-closeout.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/implementing-work/references/implementation-and-closeout.md", "typeCheckCommand"),
            ("skills/implementing-work/agents/change-reviewer.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/implementing-work/agents/change-reviewer.md", "classify-adoption"),
            ("skills/implementing-work/agents/change-reviewer.md", "ZAN-QUERY-TYPECHECK-001"),
            ("skills/implementing-work/agents/change-reviewer.md", "ZAN-QUERY-CONTRACT-001"),
            ("skills/implementing-work/agents/change-reviewer.md", "Review Scope Lock"),
            ("skills/local-change-review/SKILL.md", "merge-request-review/references/zan-conformance.md"),
            ("skills/local-change-review/SKILL.md", "merge-request-review/references/review-checklist.md"),
            ("skills/local-change-review/SKILL.md", "local-review-preflight.mjs"),
            ("skills/local-change-review/SKILL.md", "只读上下文 ≠ 阻断整改范围"),
            ("skills/local-change-review/SKILL.md", "relatedTests"),
            ("skills/local-change-review/SKILL.md", "状态多写入点与生命周期同步检查"),
            ("skills/merge-request-review/references/review-checklist.md", "只读上下文与阻断整改范围必须分离"),
            ("skills/merge-request-review/references/review-checklist.md", "状态多写入点与生命周期同步"),
            ("references/change-consistency.md", "评审边界与下游影响处置"),
            ("skills/submitting-for-test/references/execution-procedure.md", "merge-request-review/references/zan-conformance.md"),
            ("references/local-verification.md", "typeCheckCommand"),
            ("references/local-verification.md", "contract:release-check"),
            ("references/local-verification.md", "尽可能不跑项目级全仓"),
        ]
        for relative_path, needle in targets:
            with self.subTest(path=relative_path, needle=needle):
                text = (PLUGIN_ROOT / relative_path).read_text()
                self.assertIn(needle, text)

    def test_relative_links_resolve_to_existing_files(self):
        sources = [
            SKILLS / "executing-tapd-plan/references/executing.md",
            SKILLS / "implementing-work/references/development-rules.md",
            SKILLS / "implementing-work/agents/task-implementer.md",
            SKILLS / "implementing-work/references/implementation-and-closeout.md",
            SKILLS / "implementing-work/agents/change-reviewer.md",
            SKILLS / "submitting-for-test/references/execution-procedure.md",
        ]
        target = (SKILLS / "merge-request-review/references/zan-conformance.md").resolve()
        for source in sources:
            with self.subTest(source=str(source.relative_to(PLUGIN_ROOT))):
                resolved = (source.parent / "../../merge-request-review/references/zan-conformance.md").resolve()
                self.assertEqual(resolved, target)
                self.assertTrue(resolved.is_file())


if __name__ == "__main__":
    unittest.main()
