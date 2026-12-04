# -*- coding: utf-8 -*-
"""
================================================================================
 TP-Link 路由器密码验证机制 —— 初学者教学演示
================================================================================

【这个教程演示了什么？】

    TP-Link（以及大多数现代路由器）在管理员登录时，并不是把你输入的密码
    原封不动地发给设备去比对，而是采用了一套更安全的设计。本文件用纯
    Python（不依赖任何第三方库）把这套机制拆解成三个可以运行、可以观察
    的核心原理，帮助你从"看懂概念"到"跑通代码"。

    三大核心原理：

    1) 加盐哈希处理 (Salted Hash)
       ------------------------------------------------------------------
       路由器会生成一个随机的"盐值 (salt)"，把它和你的密码拼接在一起，
       再用 SHA-256 这样的"单向加密算法"计算出一个固定长度的哈希值。
       - 为什么要加盐？
         如果两个用户密码相同，直接哈希得到的结果也相同，攻击者可以用
         "彩虹表"反查。加上随机盐值后，即使密码一样，哈希结果也不一样。
       - 为什么用哈希而不是加密？
         哈希是"单向"的：能从密码算出哈希，但无法从哈希反推密码。设备
         只需保存哈希值，即使数据库泄露，攻击者也拿不到明文密码。

    2) 提交哈希对比 (Client-side Hash + Token)
       ------------------------------------------------------------------
       在浏览器里，前端 JS 会先向设备请求盐值，然后在"本地"就把密码和
       盐值组合、算出哈希值，只把这个哈希值发给后端。后端拿它和自己保存
       的哈希值比对：
       - 一致   -> 验证通过，服务器返回一个会话 token（后续操作凭它通行）。
       - 不一致 -> 验证失败。
       好处：真正的密码明文从始至终都没有在网络上传输过，降低了被窃听风险。

    3) 防暴力破解 (Brute-force Protection)
       ------------------------------------------------------------------
       为了防止攻击者不停地穷举密码，验证层叠加了动态策略：
       - 失败次数累计：每失败一次，计数 +1（按 IP / Session 记录）。
       - 指数退避延迟 (Exponential Backoff)：连续失败达到阈值（通常 3 次）
         后，下一次请求会被强制"挂起 (sleep)"若干秒，且失败越多，等待时间
         呈指数级增长，大幅拖慢攻击速度。
       - 物理复位重置：按住 Reset 键 5~10 秒，硬件擦除保存管理员哈希的分区，
         设备回到"强制创建密码"状态（这是终极手段，本教程用 reset() 模拟）。

【怎么运行？】

    在命令行里执行：

        python tutorial_auth_demo.py

    程序会依次演示上面三个模块，并打印出每一步的详细说明，方便你对照理解。

【阅读建议】

    初学者可以按这个顺序看代码：
        main()  ->  SaltHashDemo  ->  LoginSimulator  ->  BruteForceProtection
    main() 会告诉你整个流程是怎么串起来的，其余三个类各自负责一个原理。

================================================================================
"""

# ------------------------------------------------------------------------------
# 标准库导入（本教程只用到 Python 自带的库，无需 pip 安装任何东西）
# ------------------------------------------------------------------------------
import hashlib   # 提供 SHA-256 等哈希算法
import secrets    # 提供"密码学安全"的随机数生成（比普通 random 更适合做盐值）
import time       # 提供 sleep()，用来模拟指数退避的"强制等待"
import uuid       # 用来生成全球唯一的会话 token


# ==============================================================================
# 一个小工具：把字节序列转成十六进制字符串，方便打印观察
# ==============================================================================
def to_hex(data: bytes) -> str:
    """
    把 bytes 类型的数据转换成十六进制字符串。

    SHA-256 计算出来的是"字节 (bytes)"，直接打印会看到一堆 b'\\x..' 很难读。
    转成十六进制字符串后，就是一串我们熟悉的 0~9、a~f 字符，方便观察。
    """
    return data.hex()


# ==============================================================================
# 模块 1：SaltHashDemo —— 演示"加盐哈希"的生成与验证
# ==============================================================================
class SaltHashDemo:
    """
    演示原理一：加盐哈希处理。

    核心思想：
        哈希值 = SHA-256( 盐值 + 密码 )

    设备只保存 "盐值" 和 "哈希值"，不保存密码明文。
    验证时，用同样的盐值 + 用户输入的密码重新算一次哈希，比对是否一致。
    """

    def __init__(self):
        # 生成一个随机盐值。
        # secrets.token_hex(16) 会返回 32 个字符的随机十六进制字符串（16 字节）。
        # 用 secrets 而不是 random，是因为 secrets 专为安全场景设计，不可预测。
        self.salt = secrets.token_hex(16)

    def compute_hash(self, password: str) -> str:
        """
        根据"盐值 + 密码"计算 SHA-256 哈希值。

        参数：
            password: 用户输入的明文密码（字符串）
        返回：
            十六进制表示的哈希值（字符串）
        """
        # 第 1 步：把盐值和密码拼接起来。
        #   注意：哈希算法只接受 bytes，所以要用 .encode() 把字符串编码成字节。
        combined = (self.salt + password).encode("utf-8")

        # 第 2 步：用 SHA-256 计算哈希，得到 32 字节的摘要。
        digest = hashlib.sha256(combined).digest()

        # 第 3 步：转成十六进制字符串返回，方便观察和比对。
        return to_hex(digest)

    def verify(self, password: str, expected_hash: str) -> bool:
        """
        验证密码是否正确。

        做法：用当前盐值把输入的密码重新算一次哈希，
              再和"保存下来的正确哈希值 (expected_hash)"比对。
        """
        # 重新计算输入密码对应的哈希
        actual_hash = self.compute_hash(password)

        # 使用 secrets.compare_digest 做"定长比较"，
        # 它能防止"计时攻击 (timing attack)"——普通 == 比较会在第一个不同字符处
        # 就返回，攻击者可借此逐位猜测；compare_digest 则始终花相同时间。
        return secrets.compare_digest(actual_hash, expected_hash)

    def demo(self):
        """运行一个完整的演示，并打印每一步的观察结果。"""
        print("【演示】相同的密码，不同的盐值 -> 哈希结果完全不同")

        password = "admin123"   # 假设这是管理员设置的密码

        # 用第一个实例（自带随机盐值 A）计算哈希
        hash_a = self.compute_hash(password)
        print(f"  盐值 A        : {self.salt}")
        print(f"  密码          : {password}")
        print(f"  哈希值(盐 A)  : {hash_a}")

        # 再造一个实例，它会自动生成另一个随机盐值 B
        another = SaltHashDemo()
        hash_b = another.compute_hash(password)
        print(f"  盐值 B        : {another.salt}")
        print(f"  哈希值(盐 B)  : {hash_b}")

        print(f"\n  -> 两次哈希是否相同？ {hash_a == hash_b}")
        print("     （密码一样，但因为盐值不同，哈希也不一样，这就是加盐的意义）")

        # 演示验证：正确密码通过，错误密码被拒绝
        print("\n【演示】验证过程")
        print(f"  用正确密码 '{password}' 验证 : {self.verify(password, hash_a)}")
        print(f"  用错误密码 'wrong999' 验证   : {self.verify('wrong999', hash_a)}")


# ==============================================================================
# 模块 2：LoginSimulator —— 模拟"前端算哈希 -> 后端比对 -> 返回 token"
# ==============================================================================
class LoginSimulator:
    """
    演示原理二：提交哈希对比。

    我们用两个内部角色来模拟真实的路由器登录：
        - "前端 (browser)"：负责向设备要盐值，并在本地把密码算成哈希。
        - "后端 (router)"  ：保存正确的盐值和哈希值，负责比对并颁发 token。

    真实场景里，前端是浏览器里的 JS，后端是路由器固件；
    这里为了教学，把它们写成同一个类里的不同方法，并加了注释区分。
    """

    def __init__(self, correct_password: str):
        """
        初始化"路由器后端"。

        参数：
            correct_password: 管理员设置的真实密码。
        说明：
            设备初始化时会做一件事：生成盐值，算出正确哈希，然后
            【只保存盐值和哈希，丢弃密码明文】。这里我们也照做。
        """
        # === 后端保存的数据（相当于写进路由器 Flash 的内容）===
        self._salt = secrets.token_hex(16)                 # 保存的盐值
        combined = (self._salt + correct_password).encode("utf-8")
        self._stored_hash = to_hex(hashlib.sha256(combined).digest())  # 保存的哈希

        # 注意：这里故意【不保存】correct_password，模拟"设备不知道你的明文密码"。

        # 当前有效的会话 token（登录成功后才会被赋值）
        self.session_token = None

    # ---------------- 前端侧的方法 ----------------
    def frontend_request_salt(self) -> str:
        """
        【前端动作 1】向设备请求盐值。

        真实场景：浏览器 JS 发一个请求，路由器把盐值返回给它。
        """
        print("  [前端] 向路由器请求盐值...")
        # 后端把盐值公开返回（盐值本身不是秘密，可以公开）
        return self._salt

    def frontend_compute_hash(self, password: str) -> str:
        """
        【前端动作 2】在浏览器本地计算哈希值。

        关键点：密码明文只在前端本地参与运算，算完哈希后，
                发送到网络上的只有哈希值，而不是密码本身。
        """
        salt = self.frontend_request_salt()      # 先拿到盐值
        combined = (salt + password).encode("utf-8")
        client_hash = to_hex(hashlib.sha256(combined).digest())
        print(f"  [前端] 已在本地算出哈希（密码明文不会上网）: {client_hash[:32]}...")
        return client_hash

    # ---------------- 后端侧的方法 ----------------
    def backend_verify(self, client_hash: str) -> bool:
        """
        【后端动作】比对前端提交的哈希值，通过则颁发 token。

        参数：
            client_hash: 前端算好、通过网络提交上来的哈希值。
        返回：
            True  -> 验证通过（并已生成 session token）
            False -> 验证失败
        """
        print("  [后端] 收到前端提交的哈希，正在与保存的哈希比对...")

        # 使用防计时攻击的比较方式
        if secrets.compare_digest(client_hash, self._stored_hash):
            # 验证通过：生成一个随机的、唯一的会话 token
            self.session_token = str(uuid.uuid4())
            print(f"  [后端] 比对一致，验证通过！颁发 session token: {self.session_token}")
            return True
        else:
            print("  [后端] 比对不一致，验证失败。")
            return False

    def login(self, password: str) -> bool:
        """
        把"前端算哈希 -> 提交 -> 后端比对"整个流程串起来，方便调用。
        """
        client_hash = self.frontend_compute_hash(password)   # 前端
        return self.backend_verify(client_hash)              # 后端

    def demo(self):
        """运行演示：分别用正确密码和错误密码登录，观察结果。"""
        print("【演示】使用正确密码登录")
        self.login("admin123")

        print("\n【演示】使用错误密码登录")
        # 为了演示失败，这里新建一个后端（它的正确密码仍是 admin123）
        another_router = LoginSimulator("admin123")
        another_router.login("hacker666")


# ==============================================================================
# 模块 3：BruteForceProtection —— 演示失败计数 + 指数退避 + 物理复位
# ==============================================================================
class BruteForceProtection:
    """
    演示原理三：防暴力破解。

    它在 LoginSimulator 的基础上，加了一层"防护策略"：
        - 记录失败次数；
        - 连续失败达到阈值后，触发指数退避延迟（强制 sleep）；
        - 提供 reset() 模拟"物理复位"，清空计数与凭证。
    """

    def __init__(self, correct_password: str, max_free_attempts: int = 3):
        """
        参数：
            correct_password   : 管理员真实密码。
            max_free_attempts  : 触发延迟惩罚前，允许的"免费"失败次数（默认 3）。
        """
        # 内部复用一个登录模拟器来处理"算哈希 + 比对"的核心逻辑
        self._login = LoginSimulator(correct_password)

        self.max_free_attempts = max_free_attempts   # 阈值：连续失败几次后开始惩罚
        self.fail_count = 0                          # 当前累计的失败次数
        self.base_delay = 1.0                        # 指数退避的基础延迟（秒）

        # 为了演示时不用真的等太久，这里把实际 sleep 时间"缩放"一下。
        # 真实设备可能等几秒到几分钟；教学演示里我们只等一小会儿。
        self._demo_speed = 0.2

    def _current_delay(self) -> float:
        """
        计算本次请求需要被"挂起"多少秒（指数退避）。

        规则：
            - 失败次数 < 阈值：不延迟（返回 0）。
            - 失败次数 >= 阈值：延迟 = base_delay * 2^(超过阈值的次数)。
              例如阈值 3，第 4 次失败后等 1s，第 5 次等 2s，第 6 次等 4s……
              失败越多，等待时间翻倍增长，攻击速度被急剧拖慢。
        """
        if self.fail_count < self.max_free_attempts:
            return 0.0
        # 超过阈值的部分决定指数
        exponent = self.fail_count - self.max_free_attempts
        return self.base_delay * (2 ** exponent)

    def attempt_login(self, password: str) -> bool:
        """
        尝试登录一次，并应用防暴力破解策略。

        返回：True 表示登录成功；False 表示失败。
        """
        # 第 1 步：如果已经失败很多次，先执行"延迟惩罚"
        delay = self._current_delay()
        if delay > 0:
            real_wait = delay * self._demo_speed   # 演示用的缩短等待
            print(f"  [防护] 已连续失败 {self.fail_count} 次，触发指数退避："
                  f"本次请求挂起 {delay:.1f} 秒（演示实际等待 {real_wait:.2f}s）...")
            time.sleep(real_wait)

        # 第 2 步：执行真正的登录比对
        print(f"  [尝试] 使用密码 '{password}' 登录...")
        success = self._login.login(password)

        # 第 3 步：根据结果更新失败计数
        if success:
            print("  [结果] 登录成功！失败计数清零。")
            self.fail_count = 0        # 成功后清零，重新给用户机会
        else:
            self.fail_count += 1       # 失败则累加
            print(f"  [结果] 登录失败，失败计数累计到 {self.fail_count} 次。")

        return success

    def reset(self):
        """
        模拟"物理复位"（按住 Reset 键 5~10 秒）。

        真实设备：硬件擦除保存管理员哈希的 Flash 分区，回到强制建密码状态。
        这里我们：清空失败计数、清空 token，并重新初始化凭证，
                  表示"设备被恢复到出厂状态，之前的锁定和计数都失效了"。
        """
        print("\n  [复位] 检测到 Reset 键被长按，硬件擦除管理员凭证分区...")
        self.fail_count = 0
        self._login.session_token = None
        print("  [复位] 完成。失败计数已清零，设备回到'强制创建密码'状态。")
        print("         （攻击者积累的锁定被物理手段彻底解除，这也是终极后门）")

    def demo(self):
        """
        运行演示：连续用错误密码攻击，观察失败计数与延迟的增长，
        最后演示物理复位如何重置一切。
        """
        print("【演示】模拟攻击者连续暴力尝试（阈值 = 3 次）\n")

        # 连续尝试 6 次错误密码，观察从第 4 次开始出现指数退避
        for i in range(1, 7):
            print(f"--- 第 {i} 次尝试 ---")
            self.attempt_login(f"guess{i:03d}")   # 每次都用错误的密码
            print()

        # 演示物理复位：一切归零
        self.reset()

        # 复位后可以正常使用正确密码登录
        print("\n【演示】复位后使用正确密码登录")
        self.attempt_login("admin123")


# ==============================================================================
# main() —— 把三个模块的演示串起来，带清晰的分隔与说明
# ==============================================================================
def main():
    """
    程序入口：依次演示三大核心原理。

    为了让输出清晰易读，我们用统一的分隔线把每个部分隔开，
    并在每部分开始前打印一段说明，告诉你接下来要看什么。
    """
    # 一条用于分隔的横线，复用多次
    line = "=" * 70

    print(line)
    print("TP-Link 路由器密码验证机制 —— 教学演示程序")
    print(line)
    print("本程序将依次演示三大核心原理：")
    print("  1. 加盐哈希处理")
    print("  2. 提交哈希对比（前端算哈希 + 后端发 token）")
    print("  3. 防暴力破解（失败计数 + 指数退避 + 物理复位）")
    print()

    # ------------------- 第一部分：加盐哈希 -------------------
    print(line)
    print("第一部分：加盐哈希处理 (SaltHashDemo)")
    print(line)
    print("说明：盐值是随机生成的，即使密码相同，不同盐值也会得到不同哈希。")
    print("      设备只保存盐值和哈希，不保存密码明文。\n")
    SaltHashDemo().demo()
    print()

    # ------------------- 第二部分：提交哈希对比 -------------------
    print(line)
    print("第二部分：提交哈希对比 (LoginSimulator)")
    print(line)
    print("说明：前端在本地把密码算成哈希后再提交，网络上不传密码明文；")
    print("      后端比对通过后，颁发一个会话 token 供后续操作使用。\n")
    LoginSimulator("admin123").demo()
    print()

    # ------------------- 第三部分：防暴力破解 -------------------
    print(line)
    print("第三部分：防暴力破解 (BruteForceProtection)")
    print(line)
    print("说明：连续失败达到阈值后触发指数退避延迟，失败越多等待越久；")
    print("      物理复位（Reset 键）则是解除锁定的终极手段。\n")
    BruteForceProtection("admin123", max_free_attempts=3).demo()
    print()

    # ------------------- 结束语 -------------------
    print(line)
    print("演示结束。")
    print(line)
    print("回顾三大原理：")
    print("  ① 加盐哈希：随机盐 + SHA-256，让相同密码也有不同哈希，且不存明文。")
    print("  ② 提交哈希对比：前端本地算哈希再提交，后端比对通过后发 session token。")
    print("  ③ 防暴力破解：失败计数 + 指数退避延迟 + 物理复位重置。")
    print("\n小提示：本文件仅用于安全学习，请把它用在正当的防御与理解上。")


# ------------------------------------------------------------------------------
# 程序入口：只有直接运行本文件时才会执行 main()
# （如果本文件被别的程序 import，则不会自动运行）
# ------------------------------------------------------------------------------
if __name__ == "__main__":
    main()
