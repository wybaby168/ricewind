// The same Epic RigLogic evaluator is linked into the native checker and the
// browser. This ABI only accepts the bundled, versioned behaviour DNA.
#include <type_traits>
#include <riglogic/RigLogic.h>
#include <cstdint>
#include <cstring>
#include <algorithm>
namespace {
using namespace rl4;
alignas(16) unsigned char bytes[65536];
float inputs[32], solved[64];
RigLogic* logic = nullptr;
RigInstance* pose = nullptr;
}
extern "C" {
unsigned char* dnaBytes(){return bytes;}
float* controls(){return inputs;}
float* result(){return solved;}
int bindFace(unsigned length){
    if(logic || !length || length>sizeof(bytes))return -1;
    auto stream=makeScoped<MemoryStream>();
    stream->write(reinterpret_cast<const char*>(bytes),length);
    stream->seek(0);
    auto reader=makeScoped<BinaryStreamReader>(stream.get(),DataLayer::Behavior);
    reader->read();
    if(!sc::Status::isOk())return -2;
    if(reader->getRawControlCount()!=20 || reader->getJointCount()!=4 ||
       reader->getBlendShapeChannelCount()!=28 || reader->getLODCount()!=2 ||
       std::strcmp(reader->getDBName().c_str(),"Ricewind-19")!=0)return -3;
    Configuration options;
    options.calculationType=CalculationType::Scalar;
    options.floatingPointType=FloatingPointType::Float;
    options.loadAnimatedMaps=options.loadMachineLearnedBehavior=false;
    options.loadRBFBehavior=options.loadTwistSwingBehavior=false;
    logic=RigLogic::create(reader.get(),options);
    pose=RigInstance::create(logic);
    return pose->getRawControlCount();
}
int solveFace(int lod){
    if(!pose || lod<0 || lod>1)return -1;
    pose->setLOD(static_cast<std::uint16_t>(lod));
    auto raw=pose->getRawControlValues();
    std::copy_n(inputs,20,raw.data());
    logic->calculate(pose);
    auto b=pose->getBlendShapeOutputs(),j=pose->getJointOutputs();
    if(b.size()!=28 || j.size()!=36)return -2;
    std::copy_n(b.data(),28,solved);
    std::copy_n(j.data(),36,solved+28);
    return 64;
}
}
