# Commit plan MOB-E7-04

Nhánh đơn từ `65d45d01837a99475bb3419945529d90900751b1`, PR đích `dev`. Tối đa 30 commit. Mỗi nhóm có một kết quả kiểm chứng được và đi cùng test khi hai phần phụ thuộc chặt.

| Thứ tự | Nhóm | Kiểm chứng khi stage |
| --- | --- | --- |
| 1 | Audit dependency, thiết kế, ma trận và commit plan | Review contract khớp web/mobile và staged diff check. |
| 2 | Framing và visible-side guided view | Guided view Jest, typecheck. |
| 3 | Route hotspot với collider đầy đủ | Collision Jest, typecheck. |
| 4 | Controller nhận intent, movement, cancel và reduced motion | Controller Jest, typecheck. |
| 5 | Gallery story và asset revision | Gallery Jest, typecheck, lint. |
| 6 | Kiểm chứng và bàn giao | Targeted và full Jest, Hermes, native, review toàn diff. |

Nếu hai nhóm không thể compile hoặc kiểm chứng độc lập, commit chung. Bảng ledger với SHA thực tế nằm trong [verification.md](verification.md). Commit bàn giao dùng SHA ghi ở báo cáo cuối.
