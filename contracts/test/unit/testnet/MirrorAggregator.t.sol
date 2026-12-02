// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {MirrorAggregator} from 'contracts/testnet/MirrorAggregator.sol';
import {Test} from 'forge-std/Test.sol';
import {IMirrorAggregator} from 'interfaces/IMirrorAggregator.sol';

contract UnitMirrorAggregator is Test {
  uint80 internal constant _PHASE_1 = 1 << 64;
  uint80 internal constant _PHASE_2 = 2 << 64;

  address internal _writer = makeAddr('writer');
  MirrorAggregator internal _mirror = new MirrorAggregator(_writer, 8, 'RHSPY / USD');

  function test_WhenTheWriterIsTheZeroAddress() external {
    vm.expectRevert(IMirrorAggregator.MirrorAggregator_ZeroWriter.selector);
    new MirrorAggregator(address(0), 8, 'x');
  }

  function test_WhenTheCallerIsNotTheWriter() external {
    vm.expectRevert(IMirrorAggregator.MirrorAggregator_OnlyWriter.selector);
    _mirror.setRounds(_ids(_PHASE_1 | 7), _answers(1), _times(100));
  }

  function test_WhenTheArraysDifferInLength() external {
    vm.prank(_writer);
    vm.expectRevert(IMirrorAggregator.MirrorAggregator_LengthMismatch.selector);
    _mirror.setRounds(_ids(_PHASE_1 | 7), new int256[](0), _times(100));
  }

  function test_WhenARoundIdIsNotAboveTheLatest() external {
    vm.startPrank(_writer);
    _mirror.setRounds(_ids(_PHASE_1 | 7), _answers(1), _times(100));
    vm.expectRevert(
      abi.encodeWithSelector(IMirrorAggregator.MirrorAggregator_RoundNotIncreasing.selector, _PHASE_1 | 7)
    );
    _mirror.setRounds(_ids(_PHASE_1 | 7), _answers(1), _times(100));
  }

  function test_WhenAnUpdateTimeIsZeroOrGoesBackInsideAPhase() external {
    vm.startPrank(_writer);
    vm.expectRevert(abi.encodeWithSelector(IMirrorAggregator.MirrorAggregator_InvalidUpdatedAt.selector, _PHASE_1 | 7));
    _mirror.setRounds(_ids(_PHASE_1 | 7), _answers(1), _times(0));

    _mirror.setRounds(_ids(_PHASE_1 | 7), _answers(1), _times(100));
    vm.expectRevert(abi.encodeWithSelector(IMirrorAggregator.MirrorAggregator_InvalidUpdatedAt.selector, _PHASE_1 | 8));
    _mirror.setRounds(_ids(_PHASE_1 | 8), _answers(1), _times(99));
  }

  function test_WhenARoundWasNeverWritten() external {
    vm.expectRevert(abi.encodeWithSelector(IMirrorAggregator.MirrorAggregator_UnknownRound.selector, 0));
    _mirror.latestRoundData();
    vm.expectRevert(abi.encodeWithSelector(IMirrorAggregator.MirrorAggregator_UnknownRound.selector, _PHASE_1 | 1));
    _mirror.getRoundData(_PHASE_1 | 1);
  }

  function test_WhenTheWriterAppendsRoundsAcrossAPhase() external {
    uint80[] memory _roundIds = new uint80[](3);
    _roundIds[0] = _PHASE_1 | 343;
    _roundIds[1] = _PHASE_1 | 344;
    _roundIds[2] = _PHASE_2 | 1;
    int256[] memory _prices = new int256[](3);
    _prices[0] = 738e8;
    _prices[1] = 739e8;
    _prices[2] = 740e8;
    uint256[] memory _updates = new uint256[](3);
    _updates[0] = 1000;
    _updates[1] = 1000;
    // Like SPYon's phase 2, the new phase starts before the old one's last update
    _updates[2] = 999;

    vm.expectEmit(address(_mirror));
    emit IMirrorAggregator.RoundsSet(_PHASE_1 | 343, _PHASE_2 | 1);
    vm.prank(_writer);
    _mirror.setRounds(_roundIds, _prices, _updates);

    assertEq(_mirror.firstRoundId(), _PHASE_1 | 343);
    assertEq(_mirror.latestRoundId(), _PHASE_2 | 1);
    assertEq(_mirror.decimals(), 8);
    assertEq(_mirror.description(), 'RHSPY / USD');
    (uint80 _id, int256 _answer, uint256 _startedAt, uint256 _updatedAt, uint80 _answeredIn) =
      _mirror.getRoundData(_PHASE_1 | 344);
    assertEq(_id, _PHASE_1 | 344);
    assertEq(_answer, 739e8);
    assertEq(_startedAt, 1000);
    assertEq(_updatedAt, 1000);
    assertEq(_answeredIn, _PHASE_1 | 344);
    (_id, _answer,, _updatedAt,) = _mirror.latestRoundData();
    assertEq(_id, _PHASE_2 | 1);
    assertEq(_answer, 740e8);
    assertEq(_updatedAt, 999);

    // A later batch keeps the first round
    vm.prank(_writer);
    _mirror.setRounds(_ids(_PHASE_2 | 2), _answers(741e8), _times(3000));
    assertEq(_mirror.firstRoundId(), _PHASE_1 | 343);
    assertEq(_mirror.latestRoundId(), _PHASE_2 | 2);
  }

  function _ids(uint80 _id) internal pure returns (uint80[] memory _out) {
    _out = new uint80[](1);
    _out[0] = _id;
  }

  function _answers(int256 _answer) internal pure returns (int256[] memory _out) {
    _out = new int256[](1);
    _out[0] = _answer;
  }

  function _times(uint256 _time) internal pure returns (uint256[] memory _out) {
    _out = new uint256[](1);
    _out[0] = _time;
  }
}
