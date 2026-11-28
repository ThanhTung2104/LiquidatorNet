"""Thí nghiệm 24 giây; dùng chung quyết toán cho live và khảo sát."""
from functools import lru_cache

from .abm import Agent
from .kiem_tra_s0 import health_factor
from .live import Market


class PolicyAgent(Agent):
    def options(self, q, revenue, pools, gas, price=1800, remaining_ms=24000):
        rows = super().options(q, revenue, pools, gas, price, remaining_ms)
        reward = self.market.reward(q)
        for row in rows:
            if row['ev'] is not None:
                row['ev'] += row['probability'] * reward
        return rows


class Experiment(Market):
    def __init__(self, policy, seed, gas, flash, n=3, **market_options):
        super().__init__(gas=gas, flash=flash, seed=seed, n=n, **market_options)
        self.policy = policy
        self.cap = 0 if policy == 'M0' else 90
        self.spent = 0
        self.unsafe_ms = 0
        self.entries = []
        self.agents = [PolicyAgent(**vars(agent)) for agent in self.agents]
        for agent in self.agents:
            agent.market = self
        self.initial = [agent.wallet + agent.deposit for agent in self.agents]
        self.loans = []
        self._settled = False
        self._result = None

    def reward(self, q):
        if self.policy != 'M1':
            return 0
        return min(max(0, self.cap - self.spent), q * .005)

    def entry(self, i, kind, amount):
        self.entries.append(dict(ms=self.ms, agent=self.agents[i].name,
                                 kind=kind, amount=amount))

    def register(self, choices, eligible=None):
        if len(choices) != len(self.agents):
            raise ValueError('choices must contain one decision per agent')
        if choices and isinstance(choices[0], dict):
            decisions = choices
            registered = [bool(d['registered']) for d in decisions]
            eligible_mask = [bool(d.get('eligible', False)) for d in decisions]
        else:
            registered = [bool(value) for value in choices]
            if eligible is not None:
                eligible_mask = [bool(value) for value in eligible]
            elif self.policy == 'M2':
                q = min(self.debt * .5, self.collateral * 1800 / 1.05)
                eligible_mask = [_eligible_for_credit(agent, q, self.pools)
                                 for agent in self.agents]
            else:
                eligible_mask = [True] * len(self.agents)
        if len(eligible_mask) != len(self.agents):
            raise ValueError('eligible must contain one value per agent')
        if any(yes and not ok for yes, ok in zip(registered, eligible_mask)):
            raise ValueError('ineligible agents cannot register')

        eligible_count = sum(eligible_mask)
        subsidy = min(10, self.cap / eligible_count) if self.policy == 'M2' and eligible_count else 0
        for i, (agent, yes) in enumerate(zip(self.agents, registered)):
            agent.credit = yes
            if not yes:
                continue
            amount = subsidy if eligible_mask[i] and self.policy == 'M2' else 0
            self.spent += amount
            agent.wallet -= 20 - amount
            self.entry(i, 'Phí duy trì', -20)
            self.entry(i, 'Hỗ trợ duy trì', amount)
        return dict(eligible=eligible_count, registered=sum(registered), subsidy=subsidy)

    def receipt(self, i, opp, src, q, funding):
        agent = self.agents[i]
        previous_borrowed = agent.borrowed
        previous_debt = self.debt
        won = not funding and self.open == opp
        reward = self.reward(q) if won else 0
        old_wallet = agent.wallet
        super().receipt(i, opp, src, q, funding)
        won = won and self.debt < previous_debt
        gas_cost = self.gas * (1.5 if src == 'Fl' and not funding else 1)
        self.entry(i, 'Gas', -gas_cost)
        if won:
            self.entry(i, 'Chênh lệch swap sau phí flash nếu có', agent.wallet - old_wallet)
        if agent.borrowed > previous_borrowed:
            amount = agent.borrowed - previous_borrowed
            self.loans.append(dict(agent=i, ms=self.ms, principal=amount, source=src))
            self.entry(i, 'Giải ngân ' + src, amount)
        if won:
            if reward:
                agent.wallet += reward
                self.spent += reward
                self.entry(i, 'Thưởng thành công', reward)

    def on_interval(self, start, end):
        if end > start and health_factor(self.collateral, self.price, self.debt) < 1:
            self.unsafe_ms += end - start

    def advance(self, target):
        super().advance(target)
        if self.ms >= 24000:
            self._settle_once()

    def _settle_once(self):
        if self._settled:
            return
        self._settled = True
        for loan in self.loans:
            i, source = loan['agent'], loan['source']
            agent = self.agents[i]
            original = loan['principal']
            rate = .08 if source == 'Cr' else .0325
            interest = original * rate * (24000 - loan['ms']) / 1000 / 31536000

            interest_paid = min(max(0, agent.wallet), interest)
            agent.wallet -= interest_paid
            loan['interest_due'] = interest - interest_paid

            principal_paid = min(max(0, agent.wallet), original)
            agent.wallet -= principal_paid
            loan['principal'] -= principal_paid
            agent.borrowed -= principal_paid
            debt_field = 'borrowed_cr' if source == 'Cr' else 'borrowed_cb'
            setattr(agent, debt_field, getattr(agent, debt_field) - principal_paid)
            self.pools[source] += principal_paid + interest_paid
            if principal_paid:
                self.entry(i, 'Hoàn gốc ' + source, -principal_paid)

            if interest_paid:
                self.entry(i, 'Lãi ' + source, -interest_paid)
            if loan['principal'] > 1e-9 or loan['interest_due'] > 1e-9:
                self.entry(i, 'Pending cuối kỳ ' + source,
                           loan['principal'] + loan['interest_due'])
                self.log(agent.name, 'Pending cuối kỳ',
                         'Còn nợ gốc hoặc lãi chưa thanh toán', source=source,
                         principal=loan['principal'], interest=loan['interest_due'])

        for i in self.pending:
            self.entry(i, 'Pending cuối kỳ giao dịch', 0)
            self.log(self.agents[i].name, 'Pending cuối kỳ',
                     'Giao dịch chưa được quyết toán trước khi hết kỳ')

        gains = []
        for i, agent in enumerate(self.agents):
            remaining_debt = sum(
                loan['principal'] + loan.get('interest_due', 0)
                for loan in self.loans if loan['agent'] == i
            )
            gas = sum(entry['amount'] for entry in self.entries
                      if entry['agent'] == agent.name and entry['kind'] == 'Gas')
            gains.append(agent.wallet + agent.deposit - self.initial[i]
                         - remaining_debt + gas)
        self._result = dict(
            n=len(self.agents), policy=self.policy, cap=self.cap, spent=self.spent,
            processed=self.initial_debt - self.debt, unsafe=self.unsafe_ms / 1000,
            gains=gains, ledger=self.entries, events=self.events,
            pools=self.pools.copy(),
            debt_by_agent=[dict(agent=a.name, Cb=a.borrowed_cb, Cr=a.borrowed_cr)
                           for a in self.agents],
            pending=[dict(agent=loan['agent'], source=loan['source'],
                          principal=loan['principal'],
                          interest=loan.get('interest_due', 0))
                     for loan in self.loans
                     if loan['principal'] > 1e-9 or loan.get('interest_due', 0) > 1e-9])

    def finish(self):
        self.advance(24000)
        return self._result

    def snapshot(self):
        result = super().snapshot()
        result.update(unsafe=self.unsafe_ms / 1000, unsafe_ms=self.unsafe_ms,
                      cap=self.cap, spent=self.spent, ledger=self.entries)
        if self._result is not None:
            result.update(result=self._result, pending=self._result['pending'],
                          pools=self._result['pools'],
                          debt_by_agent=self._result['debt_by_agent'])
        return result


def _eligible_for_credit(agent, q, pools):
    shortfall = max(0, q - agent.wallet)
    return min(10000 - agent.borrowed_cr, pools['Cr']) >= shortfall


@lru_cache(maxsize=96)
def prepare(policy, gas, n):
    decisions = []
    pools = dict(Cr=30000)
    probe = Experiment(policy, 1, gas, 30000, n=n)
    q = min(probe.debt * .5, probe.collateral * 1800 / 1.05)
    eligible = [_eligible_for_credit(agent, q, pools) for agent in probe.agents]
    eligible_count = sum(eligible)
    subsidy = min(10, 90 / eligible_count) if policy == 'M2' and eligible_count else 0

    for i in range(n):
        differences = []
        for j, (scenario_gas, flash) in enumerate(
                [(2, 30000), (160, 30000), (2, 5000)]):
            pair = []
            for access in (False, True):
                market = Experiment(policy, 10000 + j, scenario_gas, flash, n=n)
                for k, agent in enumerate(market.agents):
                    agent.credit = k == i and access
                pair.append(market.finish()['gains'][i])
            differences.append(pair[1] - pair[0])

        benefit = sum(differences) / len(differences)
        fee = 20 - (subsidy if eligible[i] else 0) if policy == 'M2' else 20
        decisions.append(dict(agent=f'L{i+1:02}', benefit=benefit, fee=fee,
                              eligible=eligible[i],
                              registered=eligible[i] and benefit > fee,
                              subsidy=subsidy if eligible[i] else 0))
    return tuple(decisions)


def compare(seed, gas, scarce, n=3):
    results = []
    for policy in ('M0', 'M1', 'M2'):
        decisions = [dict(decision) for decision in prepare(policy, gas, n)]
        market = Experiment(policy, seed, gas, 5000 if scarce else 30000, n=n)
        market.register(decisions)
        result = market.finish()
        for decision in decisions:
            decision['used'] = any(
                event['agent'] == decision['agent'] and event['kind'] == 'Giải ngân Cr'
                for event in result['ledger'])
        result.update(decisions=decisions, seed=seed)
        results.append(result)
    return results
