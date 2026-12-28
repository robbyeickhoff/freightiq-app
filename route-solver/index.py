"""Local OR-Tools service for FreightIQ's Suggest Order preview."""
import json
import math
import os
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.error import URLError
from urllib.request import Request, urlopen

from ortools.constraint_solver import pywrapcp, routing_enums_pb2


def matrix(value, size):
    if not isinstance(value, list) or len(value) != size:
        raise ValueError("Invalid matrix")
    for row in value:
        if not isinstance(row, list) or len(row) != size:
            raise ValueError("Invalid matrix")
        for cost in row:
            if cost is not None and (
                type(cost) not in (int, float) or not math.isfinite(cost) or not 0 <= cost <= 86400
            ):
                raise ValueError("Invalid cost")
    return value


def solve(costs, finish):
    size = len(costs)
    end = finish if finish is not None else size
    manager = pywrapcp.RoutingIndexManager(size + int(finish is None), 1, [0], [end])
    routing = pywrapcp.RoutingModel(manager)

    def cost(from_index, to_index):
        to_node = manager.IndexToNode(to_index)
        if to_node == size:
            return 0
        value = costs[manager.IndexToNode(from_index)][to_node]
        return round(value * 100) if value is not None else 0

    for origin in range(routing.Size()):
        from_node = manager.IndexToNode(origin)
        for target in range(routing.Size() + 1):
            if target == origin:
                continue
            to_node = manager.IndexToNode(target)
            if to_node < size and costs[from_node][to_node] is None:
                routing.NextVar(origin).RemoveValue(target)

    routing.SetArcCostEvaluatorOfAllVehicles(routing.RegisterTransitCallback(cost))
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.FromSeconds(1)
    solution = routing.SolveWithParameters(params)
    if not solution:
        return None

    index = solution.Value(routing.NextVar(routing.Start(0)))
    order = []
    while not routing.IsEnd(index):
        order.append(manager.IndexToNode(index))
        index = solution.Value(routing.NextVar(index))
    return order


def sequence(payload):
    if not isinstance(payload, dict):
        raise ValueError("Invalid request")
    durations = payload.get("durations")
    if not isinstance(durations, list) or not 2 <= len(durations) <= 25:
        raise ValueError("Invalid stop count")
    size = len(durations)
    finish = payload.get("finish")
    if finish is not None and (type(finish) is not int or not 0 <= finish < size):
        raise ValueError("Invalid finish")
    curbside = payload.get("curbside")
    matrix(durations, size)
    if curbside is not None:
        matrix(curbside, size)
        if any((a is None) != (b is None) for ra, rb in zip(durations, curbside)
               for a, b in zip(ra, rb)):
            raise ValueError("Inconsistent road availability")
    return {
        "road": solve(durations, finish),
        "curbside": solve(curbside, finish) if curbside is not None else None,
    }


PILOT_ACCESS_URL = (
    "https://finjqunyuyfxiesumuxk.supabase.co/rest/v1/"
    "route_learning_pilot_accounts?select=user_id&limit=1"
)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Bearer ") or len(authorization) > 8192:
            self.send_error(401)
            return
        api_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
        if not api_key:
            self.send_error(503)
            return
        # Older clients still require pilot membership. A solver attempt never spends a route.
        key = self.headers.get("X-Route-Key")
        headers = {"Authorization": authorization, "apikey": api_key}
        if key is not None:
            if not re.fullmatch("[0-9a-f]{64}", key):
                self.send_error(400)
                return
            request = Request(
                PILOT_ACCESS_URL.rsplit("/", 1)[0] + "/rpc/mobile_allowance",
                headers={**headers, "Content-Type": "application/json"},
                data=json.dumps({"p_feature": "sequence", "p_item_key": key}).encode(),
            )
        else:
            request = Request(PILOT_ACCESS_URL, headers=headers)
        try:
            with urlopen(request, timeout=2) as response:
                membership = json.load(response)
                if key is not None:
                    allowed = membership in ("available", "included", "unlimited")
                else:
                    allowed = isinstance(membership, list) and len(membership) == 1
        except (URLError, ValueError, TimeoutError):
            allowed = False
        if not allowed:
            self.send_error(403)
            return
        self.solve_request()

    def solve_request(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32768:
                raise ValueError("Invalid request size")
            result = sequence(json.loads(self.rfile.read(length)))
        except (ValueError, OverflowError):
            self.send_error(400)
            return
        body = json.dumps(result).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    class LocalHandler(handler):
        def do_POST(self):
            if self.path != "/sequence":
                self.send_error(404)
                return
            self.solve_request()

    with HTTPServer(("127.0.0.1", 8765), LocalHandler) as server:
        server.serve_forever()
